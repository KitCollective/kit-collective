import type { CatalogPickerItem, WishlistEntry } from "@kit/api-contract";
import type { SideRef } from "@/collection/side-page-model";

/**
 * The season list of one side for Samling's side page. The source is the catalog's
 * `GET /v1/catalog/clubs/:id/seasons` (TeamSeason for a Club, NationalTeam season and kit
 * seasons for a NationalTeam), the same list the wish form's season picker shows. It is the
 * master data a saved jersey's season must be linked to, so the owned seasons are always in it.
 *
 * Null hides the seasons block: no side, an empty list (no season master data for that side,
 * Track B) or a failed fetch. The page then shows the owned jerseys only.
 */
export async function loadSideSeasons(
  side: SideRef | null,
  /** `fetchClubSeasons` with the Collector's token. */
  fetchSeasons: (sideId: string) => Promise<{ seasons: CatalogPickerItem[] }>,
): Promise<CatalogPickerItem[] | null> {
  if (!side) {
    return null;
  }
  try {
    const { seasons } = await fetchSeasons(side.id);
    return seasons.length > 0 ? seasons : null;
  } catch {
    return null;
  }
}

/**
 * Seasons of the side whose home jersey is already wished for: a Wish for that side and season,
 * of type home or of any type, and of any size.
 */
export function wishedSeasonIds(entries: WishlistEntry[], side: SideRef): Set<string> {
  const wished = new Set<string>();
  for (const entry of entries) {
    const sideId = side.kind === "club" ? entry.clubId : entry.nationalTeamId;
    if (sideId === side.id && entry.seasonId && (entry.type === null || entry.type === "home")) {
      wished.add(entry.seasonId);
    }
  }
  return wished;
}
