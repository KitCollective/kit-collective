import type {
  CollectionDiscoverHome,
  CollectionDiscoverJersey,
  CollectionDiscoverTypeahead,
  CollectionJersey,
} from "@kit/api-contract";
import { KIT_TYPE_LABELS_DA } from "@kit/domain";
import { copy } from "@/locales";

/**
 * Pure Søg view-model (docs/design-system.md → Søg home and typeahead, and Revision
 * 2026-11-28). No React Native import, so it is tested without rendering.
 */

export type SearchSeeAllHref = {
  pathname: "/(tabs)/search";
  params: { shelf: "open-for-bid" };
};

export type SearchTile = {
  id: string;
  href: string;
  club: string;
  season: string;
  /** The tile's one second line. */
  detail?: string;
  crestPath: string;
  photo: CollectionDiscoverJersey["photos"][number] | null;
};

export type SearchTeam = {
  key: string;
  label: string;
  href: string;
  crestPath: string | null;
};

export type SearchCollectorRow = {
  handle: string;
  avatarUrl: string | null;
  caption: string;
  href: string;
};

export type SearchShelf =
  | { kind: "teams"; title: string; teams: SearchTeam[] }
  | { kind: "open-for-bid"; tiles: SearchTile[]; seeAllHref: SearchSeeAllHref }
  | { kind: "collectors"; rows: SearchCollectorRow[] }
  | { kind: "recently-seen"; tiles: SearchTile[] };

export const OPEN_FOR_BID_SEE_ALL_HREF: SearchSeeAllHref = {
  pathname: "/(tabs)/search",
  params: { shelf: "open-for-bid" },
};

/** Two rows of tiles on the home; the whole list is behind Se alle. */
const OPEN_FOR_BID_PREVIEW = 4;

/** Where the API serves a side's mark. It answers 404 for a side without one. */
export function sideMarkPath(side: {
  clubId?: string | null;
  nationalTeamId?: string | null;
}): string {
  return side.clubId
    ? `/v1/collection/marks/club/${side.clubId}`
    : `/v1/collection/marks/national_team/${side.nationalTeamId}`;
}

export function buildSearchTile(jersey: CollectionDiscoverJersey): SearchTile {
  return {
    id: jersey.id,
    href: `/(tabs)/search/${jersey.id}`,
    club: jersey.clubLabel,
    season: jersey.seasonLabel,
    detail: KIT_TYPE_LABELS_DA[jersey.type],
    crestPath: sideMarkPath(jersey),
    photo: jersey.photos[0] ?? null,
  };
}

/** A request that never reached the server throws a TypeError; anything else is the server. */
export function searchFailure(error: unknown): "offline" | "error" {
  return error instanceof TypeError ? "offline" : "error";
}

export type SearchFailure = ReturnType<typeof searchFailure>;

/** What a Søg list shows. A failure never replaces what is already on screen. */
export function searchBodyState({
  loading,
  failure,
  empty,
}: {
  loading: boolean;
  failure: SearchFailure | null;
  empty: boolean;
}): "loading" | "offline" | "error" | "empty" | "content" {
  if (loading) {
    return "loading";
  }
  if (!empty) {
    return "content";
  }
  return failure ?? "empty";
}

export function clubDrillHref(clubId: string, clubLabel: string): string {
  return `/(tabs)/search/club/${clubId}?label=${encodeURIComponent(clubLabel)}`;
}

export function nationalTeamDrillHref(nationalTeamId: string, nationalTeamLabel: string): string {
  return `/(tabs)/search/national-team/${nationalTeamId}?label=${encodeURIComponent(nationalTeamLabel)}`;
}

export function playerDrillHref(playerId: string, playerLabel: string): string {
  return `/(tabs)/search/player/${playerId}?label=${encodeURIComponent(playerLabel)}`;
}

export function kitDrillHref(kitId: string, label: string): string {
  return `/(tabs)/search/kit/${kitId}?label=${encodeURIComponent(label)}`;
}

export function peerProfileHref(handle: string): string {
  return `/(tabs)/search/peer/${handle}`;
}

type CountedTeam = SearchTeam & { count: number };

function mostFirst(teams: CountedTeam[]): SearchTeam[] {
  return teams
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "da"))
    .map(({ count: _count, ...team }) => team);
}

function countedTeam(
  side: { clubId?: string | null; nationalTeamId?: string | null },
  label: string,
  crestPath: string | null,
  count: number,
): CountedTeam {
  const { clubId, nationalTeamId } = side;
  return {
    key: clubId ? `club-${clubId}` : `national-team-${nationalTeamId}`,
    label,
    href: clubId
      ? clubDrillHref(clubId, label)
      : nationalTeamDrillHref(nationalTeamId ?? "", label),
    crestPath,
    count,
  };
}

/** The sides of the Collector's own jerseys. */
function myTeams(ownJerseys: CollectionJersey[]): SearchTeam[] {
  const teams = new Map<string, CountedTeam>();
  for (const jersey of ownJerseys) {
    const label = jersey.clubLabel ?? jersey.nationalTeamLabel;
    if (!label) {
      continue;
    }
    const team = countedTeam(jersey, label, jersey.markUrl ?? null, 1);
    const seen = teams.get(team.key);
    teams.set(team.key, seen ? { ...seen, count: seen.count + 1 } : team);
  }
  return mostFirst([...teams.values()]);
}

/** The sides other Collectors have most of, for a Collector without jerseys. */
function popularTeams(home: CollectionDiscoverHome): SearchTeam[] {
  return mostFirst([
    ...(home.clubs ?? []).map(({ clubId, clubLabel, jerseyCount }) =>
      countedTeam({ clubId }, clubLabel, sideMarkPath({ clubId }), jerseyCount),
    ),
    ...(home.nationalTeams ?? []).map(({ nationalTeamId, nationalTeamLabel, jerseyCount }) =>
      countedTeam(
        { nationalTeamId },
        nationalTeamLabel,
        sideMarkPath({ nationalTeamId }),
        jerseyCount,
      ),
    ),
  ]);
}

/** The shelves in screen order; a shelf with nothing is left out. `moreJerseys` is not shown. */
export function buildSearchHome(
  home: CollectionDiscoverHome,
  ownJerseys: CollectionJersey[],
): { shelves: SearchShelf[] } {
  const shelves: SearchShelf[] = [];

  // Off in Privatlivsvalg: nothing here is ordered by the Collector's own jerseys.
  const mine = home.personalised === false ? [] : myTeams(ownJerseys);
  const teams = mine.length > 0 ? mine : popularTeams(home);
  const openForBid = home.openForBid ?? [];
  const collectors = home.collectors ?? [];
  const recentlySeen = home.recentlySeen ?? [];

  if (teams.length > 0) {
    shelves.push({
      kind: "teams",
      title: mine.length > 0 ? copy.search.teams.mine : copy.search.teams.popular,
      teams,
    });
  }

  if (openForBid.length > 0) {
    shelves.push({
      kind: "open-for-bid",
      tiles: openForBid.slice(0, OPEN_FOR_BID_PREVIEW).map(buildSearchTile),
      seeAllHref: OPEN_FOR_BID_SEE_ALL_HREF,
    });
  }

  if (collectors.length > 0) {
    shelves.push({
      kind: "collectors",
      rows: collectors.map((collector) => ({
        handle: collector.handle,
        avatarUrl: collector.avatarUrl,
        caption: copy.search.collectorCounts(collector.jerseyCount, collector.openForBidCount),
        href: peerProfileHref(collector.handle),
      })),
    });
  }

  if (recentlySeen.length > 0) {
    shelves.push({ kind: "recently-seen", tiles: recentlySeen.map(buildSearchTile) });
  }

  return { shelves };
}

export type SearchHitLeading =
  | { kind: "initials"; label: string }
  | { kind: "number"; number: number }
  | { kind: "thumb"; photo: CollectionDiscoverJersey["photos"][number] }
  | { kind: "avatar"; handle: string; avatarUrl: string | null };

export type SearchHit = {
  key: string;
  name: string;
  /** Kind, then ` · n trøjer`. The kind is a caption, never a section heading. */
  caption: string;
  leading: SearchHitLeading;
  href: string;
  accessibilityLabel: string;
};

export type SearchTypeahead = {
  hits: SearchHit[];
  tiles: SearchTile[];
  jerseyCount: number;
};

/** One or two letters for the leading slot, as the Mark fallback does: first letters of two words. */
function hitInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase();
}

export function jerseyCountLabel(count: number): string {
  return copy.search.jerseyCount(count);
}

type RankedHit = SearchHit & { rank: number; jerseyCount: number };

function rankedHit(
  hit: Omit<SearchHit, "accessibilityLabel" | "caption"> & { kind: string; jerseyCount: number },
  rank: number,
): RankedHit {
  const { kind, ...rest } = hit;
  return {
    ...rest,
    caption: `${kind} · ${jerseyCountLabel(hit.jerseyCount)}`,
    accessibilityLabel: `${hit.name}, ${kind}`,
    rank,
  };
}

/**
 * Typeahead as one flat list (docs/design-system.md → Søg home and typeahead, Revision
 * 2026-10-10): clubs and national teams together, then players, kits, collectors; most
 * collected first inside a kind, ties on label in Danish order. Under the list sit the
 * jerseys the query matches, as the same tiles the home uses. The server sends no order.
 */
export function buildSearchTypeahead(typeahead: CollectionDiscoverTypeahead): SearchTypeahead {
  const ranked: RankedHit[] = [
    ...(typeahead.clubs ?? []).map((club) =>
      rankedHit(
        {
          key: `club-${club.clubId}`,
          name: club.clubLabel,
          kind: copy.search.hitKinds.club,
          jerseyCount: club.jerseyCount,
          leading: { kind: "initials", label: hitInitials(club.clubLabel) },
          href: clubDrillHref(club.clubId, club.clubLabel),
        },
        0,
      ),
    ),
    ...(typeahead.nationalTeams ?? []).map((team) =>
      rankedHit(
        {
          key: `national-team-${team.nationalTeamId}`,
          name: team.nationalTeamLabel,
          kind: copy.search.hitKinds.nationalTeam,
          jerseyCount: team.jerseyCount,
          leading: { kind: "initials", label: hitInitials(team.nationalTeamLabel) },
          href: nationalTeamDrillHref(team.nationalTeamId, team.nationalTeamLabel),
        },
        0,
      ),
    ),
    ...(typeahead.players ?? []).map((player) =>
      rankedHit(
        {
          key: `player-${player.playerId}`,
          name: player.playerLabel,
          kind: copy.search.hitKinds.player,
          jerseyCount: player.jerseyCount,
          leading:
            player.number === null
              ? { kind: "initials", label: hitInitials(player.playerLabel) }
              : { kind: "number", number: player.number },
          href: playerDrillHref(player.playerId, player.playerLabel),
        },
        1,
      ),
    ),
    ...(typeahead.kits ?? []).map((kit) =>
      rankedHit(
        {
          key: `kit-${kit.kitId}`,
          name: kit.label,
          kind: copy.search.hitKinds.kit,
          jerseyCount: kit.jerseyCount,
          leading: kit.photo
            ? { kind: "thumb", photo: kit.photo }
            : { kind: "initials", label: hitInitials(kit.label) },
          href: kitDrillHref(kit.kitId, kit.label),
        },
        2,
      ),
    ),
    ...(typeahead.collectors ?? []).map((collector) =>
      rankedHit(
        {
          key: `collector-${collector.handle}`,
          name: collector.handle,
          kind: copy.search.hitKinds.collector,
          jerseyCount: collector.jerseyCount,
          leading: { kind: "avatar", handle: collector.handle, avatarUrl: collector.avatarUrl },
          href: peerProfileHref(collector.handle),
        },
        3,
      ),
    ),
  ];
  ranked.sort(
    (left, right) =>
      left.rank - right.rank ||
      right.jerseyCount - left.jerseyCount ||
      left.name.localeCompare(right.name, "da"),
  );

  const tiles = (typeahead.jerseys ?? []).map(buildSearchTile);
  return {
    hits: ranked.map(({ rank: _rank, jerseyCount: _jerseyCount, ...hit }) => hit),
    tiles,
    jerseyCount: tiles.length,
  };
}
