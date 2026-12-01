import { emptyWishlistCriteria, type WishlistCriteria } from "@/components/wishlist-sheet-logic";

/** What a page may send Nyt ønske to start with. */
export type WishSeedParams = {
  clubId?: string;
  nationalTeamId?: string;
  sideLabel?: string;
  seasonId?: string;
  seasonLabel?: string;
};

/**
 * The criteria a new wish starts with. A side counts only with its name, which the form prints;
 * a season only together with its side.
 */
export function wishSeedCriteria({
  clubId,
  nationalTeamId,
  sideLabel,
  seasonId,
  seasonLabel,
}: WishSeedParams): WishlistCriteria {
  const sideId = clubId ?? nationalTeamId;
  if (!sideId || !sideLabel) {
    return emptyWishlistCriteria();
  }
  const side = { id: sideId, label: sideLabel };

  return {
    ...emptyWishlistCriteria(),
    ...(clubId ? { club: side } : { nationalTeam: side }),
    season: seasonId && seasonLabel ? { id: seasonId, label: seasonLabel } : null,
  };
}
