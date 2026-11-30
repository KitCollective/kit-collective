import {
  COLLECTION_SORTS,
  COLLECTION_VIEWS,
  type CollectionSort,
  type CollectionView,
} from "@/collection/collection-view-model";
import type { PromptStore } from "@/profile-prompt/dismissal";

export const COLLECTION_LAYOUTS = ["grid", "rail"] as const;
export type CollectionLayout = (typeof COLLECTION_LAYOUTS)[number];

export type CollectionViewPrefs = {
  view: CollectionView;
  sort: CollectionSort;
  layout: CollectionLayout;
};

export const COLLECTION_VIEW_PREFS_DEFAULT: CollectionViewPrefs = {
  view: "all",
  sort: "latest",
  layout: "grid",
};

/** One entry per account, so two collectors on one device keep their own choice. */
export function collectionViewPrefsKey(userId: string): string {
  return `kit.collectionViewPrefs.${userId}`;
}

function pickView(value: unknown): CollectionView {
  return COLLECTION_VIEWS.find((view) => view === value) ?? COLLECTION_VIEW_PREFS_DEFAULT.view;
}

function pickSort(value: unknown): CollectionSort {
  return COLLECTION_SORTS.find((sort) => sort === value) ?? COLLECTION_VIEW_PREFS_DEFAULT.sort;
}

function pickLayout(value: unknown): CollectionLayout {
  return (
    COLLECTION_LAYOUTS.find((layout) => layout === value) ?? COLLECTION_VIEW_PREFS_DEFAULT.layout
  );
}

/** A missing, unknown or unreadable value reads as Alle + latest added, in the grid. */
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
      view: pickView("view" in parsed ? parsed.view : undefined),
      sort: pickSort("sort" in parsed ? parsed.sort : undefined),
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
      JSON.stringify({ view: prefs.view, sort: prefs.sort, layout: prefs.layout }),
    );
    return true;
  } catch {
    return false;
  }
}
