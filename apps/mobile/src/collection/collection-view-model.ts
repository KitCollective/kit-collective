import type { CollectionJersey } from "@kit/api-contract";
import {
  type CollectionFilters,
  isMissingSeason,
  isMissingSide,
  matchesFilters,
  NO_COLLECTION_FILTERS,
  seasonStartYear,
} from "@/collection/collection-filter";
import { copy, localeTag } from "@/locales";
import { inRows } from "@/ui/large-text";

/**
 * Pure Samling view model (docs/design-system.md, Trøjerummet 5 → Revision 2026-12-03 ·
 * Samling 2.1, A and B): jerseys + search + filters + sort in; summary line, side chips, groups
 * and tiles out. No React Native import, so it is tested without rendering.
 */

export { seasonStartYear };

/** Nyeste is the API's list order (latest added first): the contract has no `createdAt`. */
export const COLLECTION_SORTS = ["newest", "oldestSeason", "sideAZ"] as const;
export type CollectionSort = (typeof COLLECTION_SORTS)[number];

/** The one status pill a tile may carry, highest priority first. */
export const TILE_STATUSES = ["new", "bids", "missingSeason", "missingSide"] as const;
export type TileStatusKind = (typeof TILE_STATUSES)[number];
export type TileStatus = { kind: TileStatusKind; label: string };

export type CollectionTile = {
  id: string;
  jersey: CollectionJersey;
  club: string;
  /** Short print of the season: `11/12`, `2006`; `–` when the season is missing. */
  season: string;
  /** Player and number. */
  detail?: string;
  /** The label of the tile's one status pill. */
  pill?: string;
  status?: TileStatusKind;
  isPrivate: boolean;
  markUrl?: string;
};

export type CollectionGroup = {
  key: string;
  /** Side name; null (no heading) when the list is not split by side. */
  label: string | null;
  count: number;
  tiles: CollectionTile[];
  /** The one side the list is narrowed to: its heading is set as the page's title. */
  filtered?: boolean;
};

/** Profil's crest row (`profile-front-model`): one crest per side, first-named order. */
export type CrestFilter = {
  key: string;
  name: string;
  markUrl?: string;
};

/** "Alle N" first, then one chip per Side (Club or NationalTeam). */
export type SideChip =
  | { kind: "all"; key: "all"; label: string; count: number }
  | { kind: "side"; key: string; label: string; count: number; markUrl?: string };

export type CollectionViewResult = {
  /** The chosen side, or null when none is or it has left the collection. */
  sideKey: string | null;
  /** How many jerseys are shown after side, search and filters. */
  count: number;
  /**
   * The chosen side's jerseys that match the search, before the filters: `filterCount` over it
   * is the live "Vis N trøjer" for a draft in the filter sheet.
   */
  beforeFilters: CollectionJersey[];
  groups: CollectionGroup[];
  /** Set when search or filters find nothing in a collection that has jerseys. */
  noResult: { title: string } | null;
};

export type CollectionListRow =
  | { kind: "heading"; key: string; label: string; count: number; filtered?: boolean }
  | { kind: "row"; key: string; tiles: CollectionTile[] };

export function teamKeyOf(jersey: CollectionJersey): string {
  return jersey.clubId ?? jersey.nationalTeamId ?? jersey.id;
}

export function teamNameOf(jersey: CollectionJersey): string {
  return jersey.clubLabel ?? jersey.nationalTeamLabel ?? "";
}

function unansweredBids(jersey: CollectionJersey): number {
  return jersey.unansweredBidCount ?? 0;
}

/** "N trøjer · N hold · ældste fra YYYY"; a part without data is left out. Null when empty. */
export function collectionSummary(jerseys: CollectionJersey[]): string | null {
  if (jerseys.length === 0) {
    return null;
  }
  const sides = new Set(jerseys.filter((jersey) => !isMissingSide(jersey)).map(teamKeyOf));
  const years = jerseys
    .map((jersey) => seasonStartYear(jersey.seasonLabel))
    .filter((year): year is number => year !== null);
  const summary = copy.collection.summary;
  return [
    summary.jerseys(jerseys.length),
    sides.size > 0 ? summary.sides(sides.size) : null,
    years.length > 0 ? summary.oldestFrom(Math.min(...years)) : null,
  ]
    .filter((part): part is string => part !== null)
    .join(summary.separator);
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

/** "Alle N", then the sides with the most jerseys first; equal counts by name. */
export function sideChips(jerseys: CollectionJersey[]): SideChip[] {
  const counts = new Map<string, number>();
  const ofASide = jerseys.filter((jersey) => !isMissingSide(jersey));
  for (const jersey of ofASide) {
    counts.set(teamKeyOf(jersey), (counts.get(teamKeyOf(jersey)) ?? 0) + 1);
  }
  const sides = crestFilters(ofASide)
    .map(
      (crest): SideChip => ({
        kind: "side",
        key: crest.key,
        label: crest.name,
        count: counts.get(crest.key) ?? 0,
        ...(crest.markUrl ? { markUrl: crest.markUrl } : {}),
      }),
    )
    .sort(
      (left, right) =>
        right.count - left.count || left.label.localeCompare(right.label, localeTag()),
    );
  return [
    { kind: "all", key: "all", label: copy.collection.crestFilter.all, count: jerseys.length },
    ...sides,
  ];
}

const TWO_YEAR_SEASON = /^\d{2}(\d{2}\/\d{2})$/;

function shortSeason(seasonLabel: string): string {
  return seasonLabel.replace(TWO_YEAR_SEASON, "$1");
}

const COMBINING_MARKS = /[\u0300-\u036f]/g;

/** Lower case without accents; the Danish letters fold too (ø → o, æ → ae, å → a). */
function fold(text: string): string {
  return text
    .toLocaleLowerCase(localeTag())
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(COMBINING_MARKS, "");
}

/**
 * Search over the Collector's own jerseys: side name, season label (also its short print),
 * player name and number. Every word of the query must match somewhere. Blank matches all.
 */
export function matchesSearch(jersey: CollectionJersey, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  const haystack = fold(
    [
      teamNameOf(jersey),
      jersey.seasonLabel,
      shortSeason(jersey.seasonLabel),
      jersey.playerLabel,
      jersey.playerNumber,
    ]
      .filter(Boolean)
      .join(" "),
  );
  return words.every((word) => haystack.includes(word));
}

/** The one pill: "Ny" > "N bud" > "Mangler sæson" > "Mangler hold". */
export function tileStatus(
  jersey: CollectionJersey,
  newIds: ReadonlySet<string>,
): TileStatus | null {
  const labels = copy.collection.tile;
  const bids = unansweredBids(jersey);
  if (newIds.has(jersey.id)) {
    return { kind: "new", label: labels.new };
  }
  if (bids > 0) {
    return { kind: "bids", label: labels.bids(bids) };
  }
  if (isMissingSeason(jersey)) {
    return { kind: "missingSeason", label: labels.missingSeason };
  }
  if (isMissingSide(jersey)) {
    return { kind: "missingSide", label: labels.missingSide };
  }
  return null;
}

const NO_NEW_IDS: ReadonlySet<string> = new Set();

/** A tile with no "Ny": the rail, Profil and every list outside Samling's grid. */
export function buildTile(jersey: CollectionJersey): CollectionTile {
  return tileOf(jersey, NO_NEW_IDS);
}

function tileOf(jersey: CollectionJersey, newIds: ReadonlySet<string>): CollectionTile {
  const status = tileStatus(jersey, newIds);
  return {
    id: jersey.id,
    jersey,
    club: teamNameOf(jersey),
    season: isMissingSeason(jersey) ? "–" : shortSeason(jersey.seasonLabel),
    detail: jersey.playerLabel
      ? [jersey.playerLabel, jersey.playerNumber].filter(Boolean).join(" ")
      : undefined,
    pill: status?.label,
    status: status?.kind,
    // Others cannot see it either way: Private, or Hidden by Staff (ADR-0074).
    isPrivate: jersey.private || jersey.hiddenByStaff === true,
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

/** Oldest season first by start year; a label without one sorts last. */
function byOldestSeason(left: CollectionJersey, right: CollectionJersey): number {
  const a = seasonStartYear(left.seasonLabel);
  const b = seasonStartYear(right.seasonLabel);
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null);
  }
  return a - b;
}

/** Jerseys from the latest hang-up first; the sort is stable, so the rest keep their order. */
function newFirst(newIds: ReadonlySet<string>) {
  return (left: CollectionJersey, right: CollectionJersey): number =>
    Number(newIds.has(right.id)) - Number(newIds.has(left.id));
}

function groupBySide(tiles: CollectionTile[]): CollectionGroup[] {
  const byKey = new Map<string, CollectionGroup>();
  for (const tile of tiles) {
    const key = teamKeyOf(tile.jersey);
    const group = byKey.get(key) ?? { key, label: teamNameOf(tile.jersey), count: 0, tiles: [] };
    group.tiles.push(tile);
    group.count += 1;
    byKey.set(key, group);
  }
  return [...byKey.values()].sort((left, right) =>
    (left.label ?? "").localeCompare(right.label ?? "", localeTag()),
  );
}

export function buildCollectionView(input: {
  /** The whole collection, latest added first. */
  jerseys: CollectionJersey[];
  /** One side's jerseys only; null is every side. */
  sideKey?: string | null;
  query?: string;
  filters?: CollectionFilters;
  sort: CollectionSort;
  /** Jerseys saved by the latest hang-up: first, and marked "Ny". */
  newIds?: ReadonlySet<string>;
}): CollectionViewResult {
  const { jerseys, sort } = input;
  const query = input.query ?? "";
  const filters = input.filters ?? NO_COLLECTION_FILTERS;
  const newIds = input.newIds ?? NO_NEW_IDS;

  const picked = jerseys.filter((jersey) => teamKeyOf(jersey) === input.sideKey);
  const sideKey = picked.length > 0 ? (input.sideKey ?? null) : null;
  const ofSide = sideKey === null ? jerseys : picked;
  const side = picked[0] ? teamNameOf(picked[0]) : null;

  const beforeFilters = ofSide.filter((jersey) => matchesSearch(jersey, query));
  const shown = beforeFilters.filter((jersey) => matchesFilters(jersey, filters));
  // Array.prototype.sort is stable: ties keep the order the API returned (latest added).
  const ordered = (sort === "oldestSeason" ? [...shown].sort(byOldestSeason) : shown)
    .slice()
    .sort(newFirst(newIds));
  const tiles = ordered.map((jersey) => tileOf(jersey, newIds));

  let groups: CollectionGroup[] = [];
  if (tiles.length > 0) {
    if (sideKey !== null) {
      groups = [{ key: sideKey, label: side, count: tiles.length, tiles, filtered: true }];
    } else if (sort === "sideAZ") {
      groups = groupBySide(tiles);
    } else {
      groups = [{ key: "all", label: null, count: tiles.length, tiles }];
    }
  }

  const noResult =
    jerseys.length > 0 && tiles.length === 0
      ? { title: copy.collection.noResult.title(side) }
      : null;

  return { sideKey, count: tiles.length, beforeFilters, groups, noResult };
}

/**
 * `numColumns={2}` cannot hold a heading, so the list is one flat array of heading and
 * rows of `columns` tiles (two, one with large text). Every group starts on a new row.
 */
export function toListRows(groups: CollectionGroup[], columns: 1 | 2): CollectionListRow[] {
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
    for (const tiles of inRows(group.tiles, columns)) {
      rows.push({ kind: "row", key: `row-${tiles[0]?.id}`, tiles });
    }
  }
  return rows;
}
