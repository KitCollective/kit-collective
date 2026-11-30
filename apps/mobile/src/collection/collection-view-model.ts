import type { CollectionJersey } from "@kit/api-contract";

/**
 * Pure Samling view-model (docs/design-system.md, Revision 2026-11-28 → Collection, and
 * Patterns → Collection grid): jerseys + crest + view + sort in, crests, groups and tiles out.
 * No React Native import, so it is tested without rendering.
 */

export const COLLECTION_VIEWS = ["all", "open", "bids", "private"] as const;
export type CollectionView = (typeof COLLECTION_VIEWS)[number];

export const COLLECTION_SORTS = ["latest", "club", "seasonNewest", "seasonOldest"] as const;
export type CollectionSort = (typeof COLLECTION_SORTS)[number];

export const COLLECTION_VIEW_LABELS_DA: Record<CollectionView, string> = {
  all: "Alle",
  open: "Åbne for bud",
  bids: "Med bud",
  private: "Private",
};

export const COLLECTION_SORT_LABELS_DA: Record<CollectionSort, string> = {
  latest: "Senest tilføjet",
  club: "Klub A–Å",
  seasonNewest: "Sæson nyeste først",
  seasonOldest: "Sæson ældste først",
};

export type CollectionTile = {
  id: string;
  jersey: CollectionJersey;
  club: string;
  /** Short print of the season: `11/12`, `2006`. */
  season: string;
  /** Player and number. */
  detail?: string;
  /** Set only while bids wait for an answer. */
  pill?: string;
  isPrivate: boolean;
  markUrl?: string;
};

export type CollectionGroup = {
  key: string;
  /** Club or national team name; null (no heading) when the list is not split by team. */
  label: string | null;
  count: number;
  tiles: CollectionTile[];
  /** The one team a crest picked: its heading is set as the page's title. */
  filtered?: boolean;
};

export type CrestFilter = {
  key: string;
  name: string;
  markUrl?: string;
};

export type CollectionViewResult = {
  /** The chosen crest, or null when none is or it has left the collection. */
  teamKey: string | null;
  /** Count of each view over the list already narrowed by the crest. */
  viewCounts: Record<CollectionView, number>;
  groups: CollectionGroup[];
  /** Set when a filter finds nothing in a collection that has jerseys. */
  noResult: { title: string } | null;
};

export type CollectionListRow =
  | { kind: "heading"; key: string; label: string; count: number; filtered?: boolean }
  | { kind: "row"; key: string; tiles: CollectionTile[] };

const SEASON_START_YEAR = /^(\d{4})/;

/** Start year = the leading four digits of the season label (`2023/24`, `2010`). */
export function seasonStartYear(seasonLabel: string): number | null {
  const match = SEASON_START_YEAR.exec(seasonLabel);
  return match?.[1] ? Number.parseInt(match[1], 10) : null;
}

export function teamKeyOf(jersey: CollectionJersey): string {
  return jersey.clubId ?? jersey.nationalTeamId ?? jersey.id;
}

export function teamNameOf(jersey: CollectionJersey): string {
  return jersey.clubLabel ?? jersey.nationalTeamLabel ?? "";
}

function unansweredBids(jersey: CollectionJersey): number {
  return jersey.unansweredBidCount ?? 0;
}

function matchesView(jersey: CollectionJersey, view: CollectionView): boolean {
  switch (view) {
    case "all":
      return true;
    case "open":
      return jersey.biddingEnabled;
    case "bids":
      return unansweredBids(jersey) > 0;
    case "private":
      return jersey.private;
  }
}

/** One crest per club and national team, in the order the collection first names them. */
export function crestFilters(jerseys: CollectionJersey[]): CrestFilter[] {
  const byKey = new Map<string, CrestFilter>();
  for (const jersey of jerseys) {
    const key = teamKeyOf(jersey);
    const crest = byKey.get(key) ?? { key, name: teamNameOf(jersey) };
    byKey.set(key, { ...crest, ...(jersey.markUrl ? { markUrl: jersey.markUrl } : {}) });
  }
  return [...byKey.values()];
}

const TWO_YEAR_SEASON = /^\d{2}(\d{2}\/\d{2})$/;

export function buildTile(jersey: CollectionJersey): CollectionTile {
  const bids = unansweredBids(jersey);
  return {
    id: jersey.id,
    jersey,
    club: teamNameOf(jersey),
    season: jersey.seasonLabel.replace(TWO_YEAR_SEASON, "$1"),
    detail: jersey.playerLabel
      ? [jersey.playerLabel, jersey.playerNumber].filter(Boolean).join(" ")
      : undefined,
    pill: bids > 0 ? `${bids} bud` : undefined,
    isPrivate: jersey.private,
    markUrl: jersey.markUrl,
  };
}

/** What Samling shows. A failed fetch is never presented as an empty collection. */
export function samlingState(input: {
  loading: boolean;
  loadFailed: boolean;
  jerseyCount: number;
}): "loading" | "error" | "empty" | "grid" {
  if (input.loading) {
    return "loading";
  }
  if (input.jerseyCount > 0) {
    return "grid";
  }
  return input.loadFailed ? "error" : "empty";
}

/** Season sorts by start year; a label without one sorts last in both directions. */
function bySeason(direction: 1 | -1) {
  return (left: CollectionJersey, right: CollectionJersey): number => {
    const a = seasonStartYear(left.seasonLabel);
    const b = seasonStartYear(right.seasonLabel);
    if (a === null && b === null) {
      return 0;
    }
    if (a === null) {
      return 1;
    }
    if (b === null) {
      return -1;
    }
    return (a - b) * direction;
  };
}

function groupByClub(tiles: CollectionTile[]): CollectionGroup[] {
  const byKey = new Map<string, CollectionGroup>();
  for (const tile of tiles) {
    const key = teamKeyOf(tile.jersey);
    const group = byKey.get(key) ?? { key, label: teamNameOf(tile.jersey), count: 0, tiles: [] };
    group.tiles.push(tile);
    group.count += 1;
    byKey.set(key, group);
  }
  return [...byKey.values()].sort((left, right) =>
    (left.label ?? "").localeCompare(right.label ?? "", "da"),
  );
}

function noResultTitle(view: CollectionView, team: string | null): string {
  const jerseys = team === null ? "trøjer" : `${team}-trøjer`;
  switch (view) {
    case "all":
      return `Ingen ${jerseys}`;
    case "open":
      return `Ingen ${jerseys} åbne for bud`;
    case "bids":
      return `Ingen ${jerseys} med bud`;
    case "private":
      return `Ingen private ${jerseys}`;
  }
}

export function buildCollectionView(input: {
  /** The whole collection, latest added first. */
  jerseys: CollectionJersey[];
  /** The chosen crest; null is Alle. */
  teamKey: string | null;
  view: CollectionView;
  sort: CollectionSort;
}): CollectionViewResult {
  const { jerseys, view, sort } = input;
  const picked = jerseys.filter((jersey) => teamKeyOf(jersey) === input.teamKey);
  const teamKey = picked.length > 0 ? input.teamKey : null;
  const ofTeam = teamKey === null ? jerseys : picked;
  const team = picked[0] ? teamNameOf(picked[0]) : null;

  const countOf = (candidate: CollectionView) =>
    ofTeam.filter((jersey) => matchesView(jersey, candidate)).length;
  const viewCounts: Record<CollectionView, number> = {
    all: countOf("all"),
    open: countOf("open"),
    bids: countOf("bids"),
    private: countOf("private"),
  };

  const filtered = ofTeam.filter((jersey) => matchesView(jersey, view));
  // Array.prototype.sort is stable: ties keep the order the API returned (latest added).
  const ordered =
    sort === "seasonNewest"
      ? [...filtered].sort(bySeason(-1))
      : sort === "seasonOldest"
        ? [...filtered].sort(bySeason(1))
        : filtered;
  const tiles = ordered.map(buildTile);

  let groups: CollectionGroup[] = [];
  if (tiles.length > 0) {
    if (teamKey !== null) {
      groups = [{ key: teamKey, label: team, count: tiles.length, tiles, filtered: true }];
    } else if (sort === "club") {
      groups = groupByClub(tiles);
    } else {
      groups = [{ key: "all", label: null, count: tiles.length, tiles }];
    }
  }

  const noResult =
    jerseys.length > 0 && tiles.length === 0 ? { title: noResultTitle(view, team) } : null;

  return { teamKey, viewCounts, groups, noResult };
}

const TILES_PER_ROW = 2;

/**
 * `numColumns={2}` cannot hold a heading, so the list is one flat array of heading and
 * two-tile rows. Every group starts on a new row.
 */
export function toListRows(groups: CollectionGroup[]): CollectionListRow[] {
  const rows: CollectionListRow[] = [];
  for (const group of groups) {
    if (group.label !== null) {
      rows.push({
        kind: "heading",
        key: `heading-${group.key}`,
        label: group.label,
        count: group.count,
        ...(group.filtered ? { filtered: true } : {}),
      });
    }
    for (let index = 0; index < group.tiles.length; index += TILES_PER_ROW) {
      const tiles = group.tiles.slice(index, index + TILES_PER_ROW);
      rows.push({ kind: "row", key: `row-${tiles[0]?.id ?? index}`, tiles });
    }
  }
  return rows;
}
