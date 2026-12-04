import type { CatalogPickerItem, CollectionJersey, WishlistEntryWrite } from "@kit/api-contract";
import { seasonStartYear } from "@/collection/collection-filter";
import {
  buildTile,
  type CollectionTile,
  teamKeyOf,
  teamNameOf,
} from "@/collection/collection-view-model";
import { copy } from "@/locales";

/**
 * Pure model of Samling's side page (docs/design-system.md, Trøjerummet 5 → Revision
 * 2026-12-03 · Samling 2.1, C): one Club's or NationalTeam's own jerseys and, when the side's
 * season list is known, the home-jersey seasons owned and missing.
 */

/** The catalog side a Wish is made for. */
export type SideRef = { kind: "club" | "nationalTeam"; id: string };

export type SeasonCell =
  | { kind: "owned"; seasonId: string; season: string; label: string; jersey: CollectionJersey }
  | { kind: "missing"; seasonId: string; season: string; label: string; wished: boolean };

export type SeasonsBlock = {
  owned: number;
  total: number;
  /** "hjemmetrøjer fra 2002 til 2014"; null when no season label has a year. */
  span: string | null;
  progressLabel: string;
  /** Oldest season first. */
  cells: SeasonCell[];
};

export type SidePage = {
  name: string;
  markUrl?: string;
  /** Null for jerseys without a side, which have no catalog side to wish for. */
  side: SideRef | null;
  /** The side's own jerseys, newest (the API's order) first. */
  tiles: CollectionTile[];
  seasons: SeasonsBlock | null;
};

const TWO_YEAR_SEASON = /^\d{2}(\d{2}\/\d{2})$/;

/** `2011/12` prints as `11/12`, as on Samling's tiles. */
function shortSeason(label: string): string {
  return label.replace(TWO_YEAR_SEASON, "$1");
}

function sideOf(jersey: CollectionJersey): SideRef | null {
  if (jersey.clubId) {
    return { kind: "club", id: jersey.clubId };
  }
  return jersey.nationalTeamId ? { kind: "nationalTeam", id: jersey.nationalTeamId } : null;
}

/** Oldest first by start year; a label without a year goes last, catalog order kept. */
function oldestFirst(seasons: CatalogPickerItem[]): CatalogPickerItem[] {
  return [...seasons].sort((left, right) => {
    const a = seasonStartYear(left.label);
    const b = seasonStartYear(right.label);
    if (a === null || b === null) {
      return Number(a === null) - Number(b === null);
    }
    return a - b;
  });
}

function seasonsBlock(
  own: CollectionJersey[],
  seasons: CatalogPickerItem[],
  wishedSeasonIds: ReadonlySet<string>,
): SeasonsBlock {
  const labels = copy.collection.sidePage.seasons;
  // `own` is newest first, so the first home jersey of a season is the one a cell opens.
  const homeBySeason = new Map<string, CollectionJersey>();
  for (const jersey of own) {
    if (jersey.type === "home" && !homeBySeason.has(jersey.seasonId)) {
      homeBySeason.set(jersey.seasonId, jersey);
    }
  }
  const ordered = oldestFirst(seasons);
  const cells = ordered.map((season): SeasonCell => {
    const printed = shortSeason(season.label);
    const jersey = homeBySeason.get(season.id);
    return jersey
      ? {
          kind: "owned",
          seasonId: season.id,
          season: printed,
          label: labels.owned(season.label),
          jersey,
        }
      : {
          kind: "missing",
          seasonId: season.id,
          season: printed,
          label: wishedSeasonIds.has(season.id)
            ? labels.wishedLabel(season.label)
            : labels.wishLabel(season.label),
          wished: wishedSeasonIds.has(season.id),
        };
  });
  const years = ordered
    .map((season) => seasonStartYear(season.label))
    .filter((year): year is number => year !== null);
  const owned = cells.filter((cell) => cell.kind === "owned").length;
  return {
    owned,
    total: cells.length,
    span: years.length > 0 ? labels.span(Math.min(...years), Math.max(...years)) : null,
    progressLabel: labels.progress(owned, cells.length),
    cells,
  };
}

export function buildSidePage(input: {
  /** The whole collection, latest added first. */
  jerseys: CollectionJersey[];
  /** A side chip's key (`teamKeyOf`). */
  sideKey: string;
  /** The side's seasons from the catalog; null until known (Track B). */
  seasons: CatalogPickerItem[] | null;
  /** Seasons of this side already on the wishlist. */
  wishedSeasonIds?: ReadonlySet<string>;
}): SidePage | null {
  const own = input.jerseys.filter((jersey) => teamKeyOf(jersey) === input.sideKey);
  const first = own[0];
  if (!first) {
    return null;
  }
  const markUrl = own.find((jersey) => jersey.markUrl)?.markUrl ?? undefined;
  return {
    name: teamNameOf(first),
    ...(markUrl ? { markUrl } : {}),
    side: sideOf(first),
    tiles: own.map(buildTile),
    seasons:
      input.seasons && input.seasons.length > 0
        ? seasonsBlock(own, input.seasons, input.wishedSeasonIds ?? new Set())
        : null,
  };
}

/** "+ Ønsk" on a missing season: the side's home jersey of that season. */
export function sideWish(side: SideRef, seasonId: string): WishlistEntryWrite {
  return side.kind === "club"
    ? { clubId: side.id, seasonId, type: "home" }
    : { nationalTeamId: side.id, seasonId, type: "home" };
}
