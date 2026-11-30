import type { CollectionJersey } from "@kit/api-contract";
import {
  buildTile,
  type CollectionTile,
  seasonStartYear,
  teamKeyOf,
  teamNameOf,
} from "@/collection/collection-view-model";

/** Pure grouping for the rail (Stativ): decade from the season, league from the jersey's season. */
export const RAIL_GROUPINGS = ["team", "decade", "league"] as const;
export type RailGrouping = (typeof RAIL_GROUPINGS)[number];

export const RAIL_GROUPING_LABELS_DA: Record<RailGrouping, string> = {
  team: "Hold",
  decade: "Årti",
  league: "Liga",
};

export type RailGroup = {
  key: string;
  label: string;
  tiles: CollectionTile[];
};

type Bucket = {
  key: string;
  label: string;
  /** Orders the groups; a group without one comes last. */
  order: string | number | null;
};

function bucketOf(jersey: CollectionJersey, by: RailGrouping): Bucket {
  switch (by) {
    case "team":
      return { key: teamKeyOf(jersey), label: teamNameOf(jersey), order: teamNameOf(jersey) };
    case "decade": {
      const year = seasonStartYear(jersey.seasonLabel);
      if (year === null) {
        return { key: "no-decade", label: "Ukendt årti", order: null };
      }
      const decade = year - (year % 10);
      const short = String(decade % 100).padStart(2, "0");
      return { key: `decade-${decade}`, label: `${short}’erne`, order: decade };
    }
    case "league":
      return jersey.leagueId && jersey.leagueLabel
        ? { key: jersey.leagueId, label: jersey.leagueLabel, order: jersey.leagueLabel }
        : { key: "no-league", label: "Uden liga", order: null };
  }
}

function compareOrder(left: Bucket["order"], right: Bucket["order"]): number {
  if (left === null || right === null) {
    return Number(left === null) - Number(right === null);
  }
  return typeof left === "number" && typeof right === "number"
    ? left - right
    : String(left).localeCompare(String(right), "da");
}

/** Oldest season first on the rail; a season without a year hangs last. */
function bySeason(left: CollectionJersey, right: CollectionJersey): number {
  return compareOrder(seasonStartYear(left.seasonLabel), seasonStartYear(right.seasonLabel));
}

export function groupForRail(jerseys: CollectionJersey[], by: RailGrouping): RailGroup[] {
  const groups = new Map<string, Bucket & { tiles: CollectionTile[] }>();
  // Array.prototype.sort is stable: equal seasons keep the order the API returned.
  for (const jersey of [...jerseys].sort(bySeason)) {
    const bucket = bucketOf(jersey, by);
    const group = groups.get(bucket.key) ?? { ...bucket, tiles: [] };
    group.tiles.push(buildTile(jersey));
    groups.set(bucket.key, group);
  }
  return [...groups.values()]
    .sort((left, right) => compareOrder(left.order, right.order))
    .map(({ key, label, tiles }) => ({ key, label, tiles }));
}
