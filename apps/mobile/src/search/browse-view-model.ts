import type { CollectionDiscoverCatalogDrill, CollectionDiscoverJersey } from "@kit/api-contract";

import { copy } from "@/locales";
import {
  buildSearchTile,
  jerseyCountLabel,
  type SearchTile,
  sideMarkPath,
} from "./search-view-model";

/** Pure view-models of the pages below Søg: club, national team, player, kit and Collector. */

type DrillKind = CollectionDiscoverCatalogDrill["kind"];

export type DrillHeading = {
  title: string;
  caption: string | null;
  season: string | null;
  crest: { path: string; name: string } | null;
};

export function drillHeading(
  kind: DrillKind,
  drill: CollectionDiscoverCatalogDrill | null,
  fallbackTitle: string,
  entityId?: string,
): DrillHeading {
  const title = drill?.title ?? fallbackTitle;
  const count = drill ? jerseyCountLabel(drill.count) : null;
  const first = drill?.jerseys[0];

  if (kind === "kit" && first) {
    return {
      title: first.clubLabel,
      caption: copy.labels.kitType[first.type],
      season: first.seasonLabel,
      crest: { path: sideMarkPath(first), name: first.clubLabel },
    };
  }

  const side =
    kind === "club"
      ? { clubId: entityId ?? first?.clubId }
      : kind === "national_team"
        ? { nationalTeamId: entityId ?? first?.nationalTeamId }
        : null;
  const hasSide = Boolean(side?.clubId ?? side?.nationalTeamId);

  return {
    title,
    caption: count,
    season: null,
    crest: side && hasSide ? { path: sideMarkPath(side), name: title } : null,
  };
}

export function drillTiles(kind: DrillKind, jerseys: CollectionDiscoverJersey[]): SearchTile[] {
  return jerseys.map((jersey) => {
    const tile = buildSearchTile(jersey);
    // The kit page's header already says the type, and every tile there has the same one.
    if (kind === "kit") {
      const { detail: _detail, ...rest } = tile;
      return rest;
    }
    return tile;
  });
}

export type WishFacets = {
  clubId?: string;
  nationalTeamId?: string;
  seasonId?: string;
  type?: CollectionDiscoverJersey["type"];
};

export type KitWishOffer = { body: string; facets: WishFacets };

/**
 * Ønsk denne (docs/design-system.md → Ønsker): on a kit page where no copy is open for bid.
 * `openIds` is null while it is unknown which jerseys are open.
 */
export function kitWishOffer(
  drill: CollectionDiscoverCatalogDrill,
  openIds: ReadonlySet<string> | null,
): KitWishOffer | null {
  if (drill.kind !== "kit" || !openIds || drill.jerseys.some((jersey) => openIds.has(jersey.id))) {
    return null;
  }

  const owners = new Set(drill.jerseys.map((jersey) => jersey.ownerHandle)).size;
  const first = drill.jerseys[0];

  return {
    body: copy.search.wishOffer.owners(owners),
    facets: first
      ? {
          ...(first.clubId
            ? { clubId: first.clubId }
            : { nationalTeamId: first.nationalTeamId ?? undefined }),
          seasonId: first.seasonId,
          type: first.type,
        }
      : {},
  };
}

export function wishFormHref(facets: WishFacets) {
  return { pathname: "/wish" as const, params: facets };
}

export function collectorCaption(location: string | null, jerseyCount: number): string {
  return [location, jerseyCountLabel(jerseyCount)].filter(Boolean).join(", ");
}

export function collectorTabs(
  jerseys: CollectionDiscoverJersey[],
  openIds: ReadonlySet<string> | null,
) {
  const open = openIds ? jerseys.filter((jersey) => openIds.has(jersey.id)) : null;

  return {
    all: { label: copy.search.collectorTabs.all(jerseys.length), jerseys },
    openForBid: open
      ? { label: copy.search.collectorTabs.openForBid(open.length), jerseys: open }
      : null,
  };
}

export type ModerationAction = "report" | "block";

/** What Rapportér and Blokér say before they act. */
export function moderationConfirm(action: ModerationAction, handle: string) {
  const words =
    action === "report"
      ? copy.search.moderation.reportConfirm
      : copy.search.moderation.blockConfirm;
  return {
    title: words.title(handle),
    consequence: words.consequence,
    confirmLabel: words.confirmLabel,
  };
}

/** What Rapportér sends: from a jersey's detail it names that jersey, from a profile nothing. */
export function reportPeerBody(userJerseyId: string | null): { userJerseyId?: string } {
  return userJerseyId ? { userJerseyId } : {};
}
