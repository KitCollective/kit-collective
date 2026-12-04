import {
  activeFilters,
  type CollectionFilters,
  toggleFilter,
} from "@/collection/collection-filter";
import { COLLECTION_SORTS, type CollectionSort } from "@/collection/collection-view-model";
import type { CollectionLayout } from "@/collection/collection-view-prefs";
import { copy } from "@/locales";
import type { IconName } from "@/ui/icon";

/**
 * Samling's tool row as data (docs/design-system.md, Trøjerummet 5 → Revision 2026-12-03 ·
 * Samling 2.1, A): the sort pill and its menu, the view button, and one removable chip per
 * active filter. No React Native import, so it is tested without rendering.
 */

export type SortOption = { value: CollectionSort; label: string; selected: boolean };

export type ActiveFilterChip = {
  key: string;
  label: string;
  /** Spoken name of the chip: it takes the filter off. */
  removeLabel: string;
  /** The filters once this chip is removed. */
  without: CollectionFilters;
};

export type ViewToggle = {
  /** The layout a tap switches to. */
  next: CollectionLayout;
  icon: IconName;
  label: string;
};

/** "Nyeste": the pill's face is the chosen sort. */
export function sortPillLabel(sort: CollectionSort): string {
  return copy.collection.sorts[sort];
}

/** Nyeste, Ældste sæson, Hold A–Å with the chosen one marked. */
export function sortOptions(sort: CollectionSort): SortOption[] {
  return COLLECTION_SORTS.map((value) => ({
    value,
    label: copy.collection.sorts[value],
    selected: value === sort,
  }));
}

/** One chip per active filter, in the sheet's group order; a tap removes only that filter. */
export function activeFilterChips(filters: CollectionFilters): ActiveFilterChip[] {
  return activeFilters(filters).map((filter) => ({
    key: filter.key,
    label: filter.label,
    removeLabel: copy.collection.filter.remove(filter.label),
    without: toggleFilter(filters, filter),
  }));
}

const LAYOUT_ICONS: Record<CollectionLayout, IconName> = {
  grid: "grid-outline",
  rail: "shirt-outline",
};

/** Gitter ⇄ Stativ: the button shows and names the layout it switches to. */
export function viewToggle(layout: CollectionLayout): ViewToggle {
  const next: CollectionLayout = layout === "grid" ? "rail" : "grid";
  return {
    next,
    icon: LAYOUT_ICONS[next],
    label: copy.collection.toolRow.showAs(copy.collection.layouts[next]),
  };
}
