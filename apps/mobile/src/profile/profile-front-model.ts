import type { CollectionJersey } from "@kit/api-contract";
import {
  buildTile,
  type CollectionTile,
  type CrestFilter,
  crestFilters,
  teamKeyOf,
} from "@/collection/collection-view-model";

/**
 * The Profil front (docs/design-system.md, Trøjerummet 5 → Changes 2026-12-01 → Own Profil
 * front): everything it shows about the collection comes from the own jersey list.
 */

export const RAIL_LENGTH = 5;
export const CREST_ROW_LENGTH = 5;

export type CollectedSide = CrestFilter & { jerseyCount: number };

export type ProfileFront = {
  /** The newest jerseys, private ones included: this is the owner's own view. */
  rail: CollectionTile[];
  jerseyCount: number;
  /** Distinct clubs and national teams. */
  sideCount: number;
  /** The sides with the most jerseys first. */
  crests: CollectedSide[];
  /** Sides that have no place in the crest row. */
  moreSides: number;
};

/** @param jerseys the own jersey list, newest first. */
export function profileFront(jerseys: CollectionJersey[]): ProfileFront {
  const ofASide = jerseys.filter((jersey) => jersey.clubId ?? jersey.nationalTeamId);
  const counts = new Map<string, number>();
  for (const jersey of ofASide) {
    counts.set(teamKeyOf(jersey), (counts.get(teamKeyOf(jersey)) ?? 0) + 1);
  }
  // The sort is stable: sides with equally many jerseys keep the newest first.
  const sides = crestFilters(ofASide)
    .map((crest) => ({ ...crest, jerseyCount: counts.get(crest.key) ?? 0 }))
    .sort((left, right) => right.jerseyCount - left.jerseyCount);

  return {
    rail: jerseys.slice(0, RAIL_LENGTH).map(buildTile),
    jerseyCount: jerseys.length,
    sideCount: sides.length,
    crests: sides.slice(0, CREST_ROW_LENGTH),
    moreSides: Math.max(0, sides.length - CREST_ROW_LENGTH),
  };
}

/** The identity line: the city while Vis by is on, and nothing else. */
export function identityCity({
  city,
  showCity,
}: {
  city: string | null;
  showCity: boolean;
}): string | null {
  return showCity && city ? city : null;
}

/**
 * Loading, error, empty or the collection. Only a first load that fails is an error: what has
 * been loaded once stays.
 */
export function frontState({
  jerseys,
  loadFailed,
}: {
  /** Null until the list has been loaded once. */
  jerseys: CollectionJersey[] | null;
  loadFailed: boolean;
}): "loading" | "error" | "empty" | "grid" {
  if (jerseys === null) {
    return loadFailed ? "error" : "loading";
  }
  return jerseys.length > 0 ? "grid" : "empty";
}
