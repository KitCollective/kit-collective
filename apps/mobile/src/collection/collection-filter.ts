import type { CollectionJersey } from "@kit/api-contract";
import type { KitType } from "@kit/domain";
import { copy } from "@/locales";

/**
 * Samling's filter model (docs/design-system.md, Trøjerummet 5 → Revision 2026-12-03 ·
 * Samling 2.1 → B Filtre): three groups, Årti, Type and Vis kun. The groups AND together;
 * the values inside one group OR. An empty group does not narrow. Pure, no React Native.
 */

/** Årti: the first year of each decade the sheet offers, from the season's start year. */
export const COLLECTION_DECADES = [1990, 2000, 2010, 2020] as const;
export type CollectionDecade = (typeof COLLECTION_DECADES)[number];

/** Type: the four kit types the sheet offers (Fjerde and Special have no chip). */
export const COLLECTION_FILTER_TYPES = [
  "home",
  "away",
  "third",
  "gk",
] as const satisfies readonly KitType[];
export type CollectionFilterType = (typeof COLLECTION_FILTER_TYPES)[number];

/** Vis kun, exactly the lock's four (decided by Nicklas 2026-12-04). */
export const COLLECTION_SHOW_ONLY = [
  "openForBids",
  "playerPrint",
  "signed",
  "missingData",
] as const;
export type CollectionShowOnly = (typeof COLLECTION_SHOW_ONLY)[number];

export type CollectionFilters = {
  decades: CollectionDecade[];
  types: CollectionFilterType[];
  showOnly: CollectionShowOnly[];
};

export const NO_COLLECTION_FILTERS: CollectionFilters = { decades: [], types: [], showOnly: [] };

/** One value in one group: a chip in the sheet, or an active filter chip on the tool row. */
export type FilterChoice =
  | { group: "decade"; value: CollectionDecade }
  | { group: "type"; value: CollectionFilterType }
  | { group: "showOnly"; value: CollectionShowOnly };

export type ActiveFilter = FilterChoice & { key: string; label: string };

const SEASON_START_YEAR = /^(\d{4})/;

/** Start year = the leading four digits of the season label (`2023/24`, `2010`). */
export function seasonStartYear(seasonLabel: string): number | null {
  const match = SEASON_START_YEAR.exec(seasonLabel);
  return match?.[1] ? Number.parseInt(match[1], 10) : null;
}

/** The decade of the season's start year, or null when the label has no start year. */
export function decadeOf(seasonLabel: string): number | null {
  const year = seasonStartYear(seasonLabel);
  return year === null ? null : year - (year % 10);
}

/**
 * The save rule requires a season and a side today, so these two are never true yet. They read
 * the data, so "Mangler sæson", "Mangler hold" and "Mangler data" light up if that ever changes.
 */
export function isMissingSeason(jersey: CollectionJersey): boolean {
  return jersey.seasonLabel.trim() === "";
}

export function isMissingSide(jersey: CollectionJersey): boolean {
  return !(jersey.clubId ?? jersey.nationalTeamId);
}

function matchesShowOnly(jersey: CollectionJersey, value: CollectionShowOnly): boolean {
  switch (value) {
    case "openForBids":
      return jersey.biddingEnabled;
    case "playerPrint":
      return Boolean(jersey.playerId);
    case "signed":
      return jersey.signed === true;
    case "missingData":
      return isMissingSeason(jersey) || isMissingSide(jersey);
  }
}

/** True when no value of the group is chosen, or the jersey matches one of them. */
function anyOf<T>(chosen: readonly T[], matches: (value: T) => boolean): boolean {
  return chosen.length === 0 || chosen.some(matches);
}

export function matchesFilters(jersey: CollectionJersey, filters: CollectionFilters): boolean {
  const decade = decadeOf(jersey.seasonLabel);
  return (
    anyOf(filters.decades, (value) => value === decade) &&
    anyOf(filters.types, (value) => value === jersey.type) &&
    anyOf(filters.showOnly, (value) => matchesShowOnly(jersey, value))
  );
}

export function hasFilters(filters: CollectionFilters): boolean {
  return filters.decades.length + filters.types.length + filters.showOnly.length > 0;
}

/** The live count behind "Vis N trøjer". */
export function filterCount(jerseys: CollectionJersey[], filters: CollectionFilters): number {
  return jerseys.filter((jersey) => matchesFilters(jersey, filters)).length;
}

/** Toggles one value; the group keeps the sheet's option order, whatever the tap order. */
function toggled<T>(options: readonly T[], chosen: readonly T[], value: T): T[] {
  const next = chosen.includes(value)
    ? chosen.filter((item) => item !== value)
    : [...chosen, value];
  return options.filter((option) => next.includes(option));
}

export function toggleFilter(filters: CollectionFilters, choice: FilterChoice): CollectionFilters {
  switch (choice.group) {
    case "decade":
      return {
        ...filters,
        decades: toggled(COLLECTION_DECADES, filters.decades, choice.value),
      };
    case "type":
      return { ...filters, types: toggled(COLLECTION_FILTER_TYPES, filters.types, choice.value) };
    case "showOnly":
      return {
        ...filters,
        showOnly: toggled(COLLECTION_SHOW_ONLY, filters.showOnly, choice.value),
      };
  }
}

/** The label of one choice, as its chip in the sheet and on the tool row reads. */
export function filterLabel(choice: FilterChoice): string {
  switch (choice.group) {
    case "decade":
      return copy.collection.filter.decade(choice.value);
    case "type":
      return copy.collection.filter.types[choice.value];
    case "showOnly":
      return copy.collection.filter.showOnly[choice.value];
  }
}

/** Every active value, groups in the sheet's order, for the removable chips on the tool row. */
export function activeFilters(filters: CollectionFilters): ActiveFilter[] {
  const choices: FilterChoice[] = [
    ...filters.decades.map((value) => ({ group: "decade" as const, value })),
    ...filters.types.map((value) => ({ group: "type" as const, value })),
    ...filters.showOnly.map((value) => ({ group: "showOnly" as const, value })),
  ];
  return choices.map((choice) => ({
    ...choice,
    key: `${choice.group}-${choice.value}`,
    label: filterLabel(choice),
  }));
}

export type ShowOnlyOption = {
  value: CollectionShowOnly;
  label: string;
  /** Jerseys that match this option on its own. */
  count: number;
  selected: boolean;
};

/**
 * The Vis kun chips with their counts. "Mangler data" never matches today (the save rule needs a
 * season and a side), so it stays out until a jersey lacks data, or while it is chosen.
 */
export function showOnlyOptions(
  jerseys: CollectionJersey[],
  filters: CollectionFilters,
): ShowOnlyOption[] {
  return COLLECTION_SHOW_ONLY.map((value) => ({
    value,
    label: copy.collection.filter.showOnly[value],
    count: jerseys.filter((jersey) => matchesShowOnly(jersey, value)).length,
    selected: filters.showOnly.includes(value),
  })).filter((option) => option.value !== "missingData" || option.count > 0 || option.selected);
}
