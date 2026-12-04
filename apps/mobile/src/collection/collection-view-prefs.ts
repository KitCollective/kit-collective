import {
  COLLECTION_DECADES,
  COLLECTION_FILTER_TYPES,
  COLLECTION_SHOW_ONLY,
  type CollectionFilters,
  NO_COLLECTION_FILTERS,
} from "@/collection/collection-filter";
import { COLLECTION_SORTS, type CollectionSort } from "@/collection/collection-view-model";
import type { PromptStore } from "@/profile-prompt/dismissal";

export const COLLECTION_LAYOUTS = ["grid", "rail"] as const;
export type CollectionLayout = (typeof COLLECTION_LAYOUTS)[number];

/** Sort, filters and layout are remembered per account; the search is not. */
export type CollectionViewPrefs = {
  sort: CollectionSort;
  filters: CollectionFilters;
  layout: CollectionLayout;
};

export const COLLECTION_VIEW_PREFS_DEFAULT: CollectionViewPrefs = {
  sort: "newest",
  filters: NO_COLLECTION_FILTERS,
  layout: "grid",
};

/** One entry per account, so two collectors on one device keep their own choice. */
export function collectionViewPrefsKey(userId: string): string {
  return `kit.collectionViewPrefs.${userId}`;
}

/** Sorts stored before Samling 2.1. Sæson nyeste først has no successor and reads as Nyeste. */
const OLD_SORTS: Record<string, CollectionSort> = {
  latest: "newest",
  club: "sideAZ",
  seasonOldest: "oldestSeason",
  seasonNewest: "newest",
};

function pickSort(value: unknown): CollectionSort {
  const current = COLLECTION_SORTS.find((sort) => sort === value);
  if (current) {
    return current;
  }
  return (typeof value === "string" && OLD_SORTS[value]) || COLLECTION_VIEW_PREFS_DEFAULT.sort;
}

function pickLayout(value: unknown): CollectionLayout {
  return (
    COLLECTION_LAYOUTS.find((layout) => layout === value) ?? COLLECTION_VIEW_PREFS_DEFAULT.layout
  );
}

/** The known values of one group, once each, in the sheet's order. */
function pickValues<T>(options: readonly T[], value: unknown): T[] {
  return Array.isArray(value) ? options.filter((option) => value.includes(option)) : [];
}

function pickFilters(value: unknown): CollectionFilters | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  return {
    decades: pickValues(COLLECTION_DECADES, "decades" in value ? value.decades : undefined),
    types: pickValues(COLLECTION_FILTER_TYPES, "types" in value ? value.types : undefined),
    showOnly: pickValues(COLLECTION_SHOW_ONLY, "showOnly" in value ? value.showOnly : undefined),
  };
}

/**
 * Before Samling 2.1 a view was stored. Åbne for bud lives on as the Åben for bud filter; Med bud
 * and Private went (decided by Nicklas 2026-12-04), so they and Alle read as no filter.
 */
function filtersFromOldView(view: unknown): CollectionFilters {
  return view === "open"
    ? { ...NO_COLLECTION_FILTERS, showOnly: ["openForBids"] }
    : NO_COLLECTION_FILTERS;
}

/** A missing, unknown or unreadable value reads as Nyeste, no filter, in the grid. */
export async function readCollectionViewPrefs(
  store: PromptStore,
  userId: string,
): Promise<CollectionViewPrefs> {
  try {
    const raw = await store.get(collectionViewPrefsKey(userId));
    if (raw == null) {
      return COLLECTION_VIEW_PREFS_DEFAULT;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return COLLECTION_VIEW_PREFS_DEFAULT;
    }
    return {
      sort: pickSort("sort" in parsed ? parsed.sort : undefined),
      filters:
        pickFilters("filters" in parsed ? parsed.filters : undefined) ??
        filtersFromOldView("view" in parsed ? parsed.view : undefined),
      layout: pickLayout("layout" in parsed ? parsed.layout : undefined),
    };
  } catch {
    return COLLECTION_VIEW_PREFS_DEFAULT;
  }
}

/** Returns false when storage fails; the choice still holds for this visit. */
export async function storeCollectionViewPrefs(
  store: PromptStore,
  userId: string,
  prefs: CollectionViewPrefs,
): Promise<boolean> {
  try {
    await store.set(
      collectionViewPrefsKey(userId),
      JSON.stringify({ sort: prefs.sort, filters: prefs.filters, layout: prefs.layout }),
    );
    return true;
  } catch {
    return false;
  }
}
