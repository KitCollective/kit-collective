import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { WishlistEntry } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { copy } from "../src/locales";
import { buildWishlistViewModel, wishDeleteConfirm } from "../src/wishlist/wishlist-view-model";

const UUID = "550e8400-e29b-41d4-a716-446655440000";
const UUID_B = "550e8400-e29b-41d4-a716-446655440001";
const UUID_C = "550e8400-e29b-41d4-a716-446655440002";

const NOW = new Date(2026, 10, 30, 12, 0);

const clubWish = {
  id: UUID,
  name: "Arsenal · 2011/12 · Hjemme · M",
  meta: "Arsenal · 2011/12 · Hjemme · M",
  clubId: UUID,
  clubLabel: "Arsenal",
  nationalTeamId: null,
  nationalTeamLabel: null,
  seasonId: UUID_B,
  seasonLabel: "2011/12",
  type: "home" as const,
  typeLabel: "Hjemme",
  size: "m" as const,
  sizeLabel: "M",
  matches: [],
  matchCount: 0,
  unseenCount: 0,
} satisfies WishlistEntry;

function match(jerseyId: string, ownerHandle: string, seen = true, foundAt = NOW) {
  return {
    jerseyId,
    thumbUrl: `/v1/collection/showcase/photos/${jerseyId}`,
    ownerHandle,
    foundAt: foundAt.toISOString(),
    seen,
  };
}

function matched(overrides: Partial<WishlistEntry> = {}): WishlistEntry {
  return {
    ...clubWish,
    matches: [match(UUID_B, "anna", false), match(UUID_C, "bo")],
    matchCount: 2,
    unseenCount: 1,
    ...overrides,
  };
}

const build = (entries: WishlistEntry[], access: "list" | "lapsed" = "list") =>
  buildWishlistViewModel(entries, access, NOW);

describe("buildWishlistViewModel", () => {
  it("owes the found-wish moment only while the large Match is unseen", () => {
    expect(build([matched()]).found[0]?.isNewMatch).toBe(true);
    expect(build([matched({ matches: [match(UUID_B, "anna", true)] })]).found[0]?.isNewMatch).toBe(
      false,
    );
  });

  it("is the empty page when there are no wishes", () => {
    expect(build([])).toEqual({
      page: "empty",
      found: [],
      searching: [],
      searchingHeading: null,
      lapsedCard: null,
      canAdd: true,
      rowAction: "more",
    });
  });

  it("names a wish by its side and type, with size under it and the season as print", () => {
    const [row] = build([clubWish]).searching;
    expect(row).toMatchObject({
      title: "Arsenal, hjemme",
      detail: "Størrelse M",
      season: "11/12",
      mark: "Arsenal",
    });
  });

  it("shows a national team the same way as a club", () => {
    const [row] = build([
      {
        ...clubWish,
        clubId: null,
        clubLabel: null,
        nationalTeamId: UUID_C,
        nationalTeamLabel: "Danmark",
        seasonLabel: "1992",
      },
    ]).searching;
    expect(row).toMatchObject({ title: "Danmark, hjemme", season: "1992" });
  });

  it("leaves open facets out of the print and says Alle størrelser", () => {
    const [row] = build([
      {
        ...clubWish,
        seasonId: null,
        seasonLabel: null,
        type: null,
        typeLabel: null,
        size: null,
        sizeLabel: null,
      },
    ]).searching;
    expect(row).toMatchObject({ title: "Arsenal", detail: "Alle størrelser", season: null });
    expect(row?.accessibilityLabel).toBe("Arsenal, Alle sæsoner, Alle størrelser, 0 nye matches");
  });

  it("titles a wish without a side by its type, or by its season alone", () => {
    const noSide = { ...clubWish, clubId: null, clubLabel: null };
    expect(build([noSide]).searching[0]).toMatchObject({ title: "Hjemme", season: "11/12" });
    expect(build([{ ...noSide, type: null, typeLabel: null }]).searching[0]).toMatchObject({
      title: "2011/12",
      season: null,
    });
  });

  it("splits found wishes from the ones still searching, and heads the rest Leder stadig", () => {
    const model = build([{ ...clubWish, id: UUID_C }, matched()]);
    expect(model.found.map((wish) => wish.id)).toEqual([UUID]);
    expect(model.searching.map((row) => row.id)).toEqual([UUID_C]);
    expect(model.searchingHeading).toBe("Leder stadig");
  });

  it("needs no heading when nothing is found", () => {
    expect(build([clubWish]).searchingHeading).toBeNull();
  });

  it("puts the wish with the newest Match first", () => {
    const older = matched({
      id: UUID_C,
      matches: [match(UUID_C, "bo", true, new Date(2026, 10, 1))],
      matchCount: 1,
    });
    expect(build([older, matched()]).found.map((wish) => wish.id)).toEqual([UUID, UUID_C]);
  });

  it("shows the newest Match large, with Send bud and the others beside it", () => {
    const [wish] = build([matched()]).found;
    expect(wish?.match).toEqual({
      jerseyId: UUID_B,
      handle: "anna",
      route: `/search/${UUID_B}`,
      thumbUrl: `/v1/collection/showcase/photos/${UUID_B}`,
      accessibilityLabel: "Arsenal, hjemme, Størrelse M, fra @anna",
    });
    expect(wish?.others.map((other) => other.route)).toEqual([`/search/${UUID_C}`]);
    expect(wish?.others.map((other) => other.handle)).toEqual(["bo"]);
    expect(wish?.bidLabel).toBe("Send bud");
    expect(wish?.bidRoute).toBe(`/(tabs)/search/send-bid/${UUID_B}?returnTo=%2F(tabs)%2Fwishlist`);
  });

  it("keeps a Match without a photo", () => {
    const [wish] = build([
      matched({ matches: [{ ...match(UUID_B, "anna"), thumbUrl: null }], matchCount: 1 }),
    ]).found;
    expect(wish?.match.thumbUrl).toBeNull();
  });

  it("says when and with whom the Match turned up", () => {
    const line = (foundAt: Date) =>
      build([matched({ matches: [match(UUID_B, "anna", true, foundAt)], matchCount: 1 })]).found[0]
        ?.line;
    expect(line(new Date(2026, 10, 30, 0, 5))).toBe("Dukkede op i dag hos anna");
    expect(line(new Date(2026, 10, 29, 23, 50))).toBe("Dukkede op i går hos anna");
    expect(line(new Date(2026, 10, 26))).toBe("Dukkede op for 4 dage siden hos anna");
    expect(line(new Date(2026, 9, 3))).toBe("Dukkede op den 3. oktober hos anna");
  });

  it("counts unseen Matches in a pill, and has no pill once all are seen", () => {
    expect(build([matched()]).found[0]?.newLabel).toBe("1 ny");
    expect(build([matched({ unseenCount: 2 })]).found[0]?.newLabel).toBe("2 nye");
    expect(build([matched({ unseenCount: 0 })]).found[0]?.newLabel).toBeNull();
  });

  it("names the facets and the number of new Matches in the accessible name", () => {
    expect(build([matched()]).found[0]?.accessibilityLabel).toBe(
      "Arsenal, hjemme, 11/12, Størrelse M, 1 ny match",
    );
  });

  it("gives each wish More, which holds Rediger and Slet", () => {
    expect(build([clubWish]).rowAction).toBe("more");
    expect(copy.wishlist.more).toEqual({ name: "Mere", editLabel: "Rediger", deleteLabel: "Slet" });
    const sheet = readFileSync(join(__dirname, "../src/wishlist/wish-more-sheet.tsx"), "utf8");
    expect(sheet).toContain("title={copy.wishlist.more.editLabel}");
    expect(sheet).toContain("title={copy.wishlist.more.deleteLabel}");
  });

  it("asks before a wish is deleted and says which one", () => {
    const row = build([clubWish]).searching[0];
    expect(row && wishDeleteConfirm(row)).toEqual({
      title: "Slet ønsket?",
      consequence: "Du får ikke længere besked om Arsenal 11/12, hjemme.",
      confirmLabel: "Slet ønske",
      cancelLabel: "Annuller",
    });
    const open = build([{ ...clubWish, seasonId: null, seasonLabel: null }]).searching[0];
    expect(open && wishDeleteConfirm(open).consequence).toBe(
      "Du får ikke længere besked om Arsenal, hjemme.",
    );
  });
});

describe("buildWishlistViewModel for a lapsed Collector", () => {
  const card = {
    title: "Plus er udløbet",
    body: "Du får ikke besked om nye trøjer.",
    buttonLabel: "Fortsæt",
  };

  it("puts the Plus er udløbet card on the list and takes adding away", () => {
    const model = build([matched()], "lapsed");
    expect(model.lapsedCard).toEqual(card);
    expect(model.canAdd).toBe(false);
  });

  it("keeps the card and takes adding away when there are no wishes", () => {
    const model = build([], "lapsed");
    expect(model.page).toBe("empty");
    expect(model.lapsedCard).toEqual(card);
    expect(model.canAdd).toBe(false);
  });

  it("offers Slet on the row instead of More", () => {
    expect(build([matched()], "lapsed").rowAction).toBe("delete");
  });

  it("keeps each wish without its Matches, so only Slet is left on the row", () => {
    const model = build([matched()], "lapsed");
    expect(model.found).toEqual([]);
    expect(model.searchingHeading).toBeNull();
    expect(model.searching[0]?.accessibilityLabel).toBe("Arsenal, hjemme, 11/12, Størrelse M");
  });
});
