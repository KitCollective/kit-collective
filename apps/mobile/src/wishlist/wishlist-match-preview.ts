import type { WishlistMatchPreview } from "@kit/api-contract";
import {
  buildWishlistWritePayload,
  type WishlistCriteria,
} from "@/components/wishlist-sheet-logic";
import { copy } from "@/locales";

/** A preview together with the criteria it answers. */
export type LoadedWishPreview = { key: string; preview: WishlistMatchPreview };

export type WishMatchRow = { label: string; thumbs: WishlistMatchPreview["matches"] };

/** What to ask the API about, or `null` while no facet is set. */
export function buildWishPreviewKey(criteria: WishlistCriteria): string | null {
  const payload = buildWishlistWritePayload(criteria);
  return Object.keys(payload).length === 0 ? null : JSON.stringify(payload);
}

/** `null` hides the row: a count for other criteria than those on screen would be wrong. */
export function resolveWishMatchRow(
  criteria: WishlistCriteria,
  loaded: LoadedWishPreview | null,
): WishMatchRow | null {
  if (loaded === null || loaded.key !== buildWishPreviewKey(criteria)) {
    return null;
  }
  return {
    label: copy.wishlist.form.matches(loaded.preview.matchCount),
    thumbs: loaded.preview.matches,
  };
}
