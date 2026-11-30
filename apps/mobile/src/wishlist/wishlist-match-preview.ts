import type { WishlistMatchPreview } from "@kit/api-contract";
import {
  buildWishlistWritePayload,
  type WishlistCriteria,
} from "@/components/wishlist-sheet-logic";

/** A preview together with the criteria it answers. */
export type LoadedWishPreview = { key: string; preview: WishlistMatchPreview };

export type WishMatchRow = { label: string; thumbs: WishlistMatchPreview["matches"] };

/** What to ask the API about, or `null` while no facet is set. */
export function buildWishPreviewKey(criteria: WishlistCriteria): string | null {
  const payload = buildWishlistWritePayload(criteria);
  return Object.keys(payload).length === 0 ? null : JSON.stringify(payload);
}

function matchLabel(count: number): string {
  if (count === 0) {
    return "Ingen matcher lige nu";
  }
  return count === 1 ? "1 trøje matcher lige nu" : `${count} trøjer matcher lige nu`;
}

/** `null` hides the row: a count for other criteria than those on screen would be wrong. */
export function resolveWishMatchRow(
  criteria: WishlistCriteria,
  loaded: LoadedWishPreview | null,
): WishMatchRow | null {
  if (loaded === null || loaded.key !== buildWishPreviewKey(criteria)) {
    return null;
  }
  return { label: matchLabel(loaded.preview.matchCount), thumbs: loaded.preview.matches };
}
