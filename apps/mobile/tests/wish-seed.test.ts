import { describe, expect, it } from "vitest";
import { emptyWishlistCriteria } from "../src/components/wishlist-sheet-logic";
import { wishSeedCriteria } from "../src/wishlist/wish-seed";

describe("wishSeedCriteria", () => {
  it("starts Nyt ønske with the club it was sent", () => {
    expect(wishSeedCriteria({ clubId: "c1", sideLabel: "Arsenal" })).toEqual({
      ...emptyWishlistCriteria(),
      club: { id: "c1", label: "Arsenal" },
    });
  });

  it("starts with the national team and the chosen season", () => {
    expect(
      wishSeedCriteria({
        nationalTeamId: "n1",
        sideLabel: "Danmark",
        seasonId: "s1",
        seasonLabel: "2006",
      }),
    ).toEqual({
      ...emptyWishlistCriteria(),
      nationalTeam: { id: "n1", label: "Danmark" },
      season: { id: "s1", label: "2006" },
    });
  });

  it("starts empty without a named side, as from the kit page's Ønsk denne", () => {
    expect(wishSeedCriteria({ clubId: "c1", seasonId: "s1" })).toEqual(emptyWishlistCriteria());
    expect(wishSeedCriteria({})).toEqual(emptyWishlistCriteria());
  });
});
