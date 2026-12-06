import type { CollectionJersey } from "@kit/api-contract";
import {
  COLLECTION_DECADES,
  COLLECTION_FILTER_TYPES,
  type CollectionFilters,
  type FilterChoice,
  filterCount,
  filterLabel,
  hasFilters,
  NO_COLLECTION_FILTERS,
  showOnlyOptions,
  toggleFilter,
} from "@/collection/collection-filter";
import { copy } from "@/locales";

/**
 * The sheet "Filtrér" as data (docs/design-system.md, Trøjerummet 5 → Revision 2026-12-03 ·
 * Samling 2.1, B): a draft of the filters that the chips change, "Nulstil", and "Vis N trøjer"
 * counted live. The grid only changes when the draft is applied. No React Native import.
 */

export type FilterSheetState = {
  open: boolean;
  /** The filters the chips show; the grid keeps its own until they are applied. */
  draft: CollectionFilters;
};

export type FilterSheetAction =
  /** The draft starts from the filters on the grid. */
  | { type: "open"; applied: CollectionFilters }
  | { type: "toggle"; choice: FilterChoice }
  | { type: "reset" }
  /** Applied or dismissed: the caller hands the draft on before it closes. */
  | { type: "close" };

export const CLOSED_FILTER_SHEET: FilterSheetState = { open: false, draft: NO_COLLECTION_FILTERS };

export function filterSheetReducer(
  state: FilterSheetState,
  action: FilterSheetAction,
): FilterSheetState {
  switch (action.type) {
    case "open":
      return { open: true, draft: action.applied };
    case "toggle":
      return { ...state, draft: toggleFilter(state.draft, action.choice) };
    case "reset":
      return { ...state, draft: NO_COLLECTION_FILTERS };
    case "close":
      return { ...state, open: false };
  }
}

export type FilterSheetOption = {
  key: string;
  label: string;
  selected: boolean;
  choice: FilterChoice;
};

export type FilterSheetGroup = {
  key: FilterChoice["group"];
  title: string;
  options: FilterSheetOption[];
};

export type FilterSheetView = {
  groups: FilterSheetGroup[];
  /** Jerseys the draft lets through. */
  count: number;
  /** "Vis N trøjer". */
  applyLabel: string;
  /** "Nulstil" only while a chip is on. */
  canReset: boolean;
};

function option(choice: FilterChoice, selected: boolean): FilterSheetOption {
  return { key: `${choice.group}-${choice.value}`, label: filterLabel(choice), selected, choice };
}

/**
 * The three groups and the button for a draft. `jerseys` is the list before filters (search
 * applied), so the count matches what the grid will show.
 */
export function filterSheetView(
  jerseys: CollectionJersey[],
  draft: CollectionFilters,
): FilterSheetView {
  const groupTitles = copy.collection.filter.groups;
  const count = filterCount(jerseys, draft);
  return {
    groups: [
      {
        key: "decade",
        title: groupTitles.decade,
        options: COLLECTION_DECADES.map((value) =>
          option({ group: "decade", value }, draft.decades.includes(value)),
        ),
      },
      {
        key: "type",
        title: groupTitles.type,
        options: COLLECTION_FILTER_TYPES.map((value) =>
          option({ group: "type", value }, draft.types.includes(value)),
        ),
      },
      {
        key: "showOnly",
        title: groupTitles.showOnly,
        // "Mangler data" stays out until a jersey lacks data (slice 1's `showOnlyOptions`).
        options: showOnlyOptions(jerseys, draft).map((showOnly) =>
          option({ group: "showOnly", value: showOnly.value }, showOnly.selected),
        ),
      },
    ],
    count,
    applyLabel: copy.collection.filter.show(count),
    canReset: hasFilters(draft),
  };
}
