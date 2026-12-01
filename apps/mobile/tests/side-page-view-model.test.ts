import type {
  CollectionDiscoverCatalogDrill,
  CollectionDiscoverDrillJersey,
} from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { buildSidePage, cardsForSeason, sideWishHref } from "../src/search/side-page-view-model";

const CLUB_ID = "11111111-1111-4111-8111-111111111111";

function jersey(
  id: string,
  seasonLabel: string,
  overrides: Omit<Partial<CollectionDiscoverDrillJersey>, "card"> & {
    card?: Partial<NonNullable<CollectionDiscoverDrillJersey["card"]>>;
  } = {},
): CollectionDiscoverDrillJersey {
  const { card, ...rest } = overrides;
  // SAFETY: the fixture sets every field the view-model reads.
  return {
    id,
    clubId: CLUB_ID,
    seasonId: `season-${seasonLabel}`,
    type: "home",
    clubLabel: "Arsenal",
    seasonLabel,
    ownerHandle: "mads_k",
    size: "m",
    photos: [{ id: `${id}-1`, photoUrl: `/photos/${id}.jpg`, role: "front" }],
    ...rest,
    card: {
      openForBid: false,
      playerLabel: null,
      playerNumber: null,
      ownerLocation: "København",
      ...card,
    },
  } as CollectionDiscoverDrillJersey;
}

function drill(
  jerseys: CollectionDiscoverDrillJersey[],
  kind: CollectionDiscoverCatalogDrill["kind"] = "club",
): CollectionDiscoverCatalogDrill {
  return { kind, id: CLUB_ID, title: "Arsenal", count: jerseys.length, jerseys };
}

const open = { card: { openForBid: true } };

describe("buildSidePage: the header line", () => {
  it.each([
    [[jersey("a", "2011/12")], "1 trøje, ingen åbne for bud"],
    [[jersey("a", "2011/12", open)], "1 trøje, 1 åben for bud"],
    [
      [
        jersey("a", "2011/12", open),
        jersey("b", "2005/06"),
        jersey("c", "2003/04"),
        jersey("d", "1998/99"),
      ],
      "4 trøjer, 1 åben for bud",
    ],
    [[jersey("a", "2011/12", open), jersey("b", "2005/06", open)], "2 trøjer, 2 åbne for bud"],
    [[], "0 trøjer, ingen åbne for bud"],
  ])("counts the jerseys and those open for bids", (jerseys, line) => {
    expect(buildSidePage(drill(jerseys)).countLine).toBe(line);
  });
});

describe("buildSidePage: the season row", () => {
  it("starts on Alle and lists each season with a jersey once, newest first", () => {
    const page = buildSidePage(
      drill([
        jersey("a", "1998/99"),
        jersey("b", "2011/12"),
        jersey("c", "2005/06"),
        // Another league's row for the same season: one tab, not two.
        jersey("d", "2011/12", { seasonId: "season-other-league" }),
      ]),
    );

    expect(page.seasons.map((season) => season.label)).toEqual(["Alle", "11/12", "05/06", "98/99"]);
  });

  it("prints a national team's years as they are", () => {
    const page = buildSidePage(drill([jersey("a", "1998"), jersey("b", "2006")], "national_team"));

    expect(page.seasons.map((season) => season.label)).toEqual(["Alle", "2006", "1998"]);
  });

  it("has only Alle when there are no jerseys", () => {
    expect(buildSidePage(drill([])).seasons.map((season) => season.label)).toEqual(["Alle"]);
  });
});

describe("buildSidePage: the cards", () => {
  it("is one card per jersey however many photos it has", () => {
    const photos = jersey("x", "2011/12").photos;
    const page = buildSidePage(
      drill([jersey("a", "2011/12", { photos: [...photos, ...photos, ...photos] })]),
    );

    expect(page.cards).toHaveLength(1);
    expect(page.cards[0]?.photo?.id).toBe("x-1");
  });

  it("puts those open for bids first and keeps the order inside both groups", () => {
    const page = buildSidePage(
      drill([
        jersey("a", "2011/12"),
        jersey("b", "2005/06", open),
        jersey("c", "2003/04"),
        jersey("d", "1998/99", open),
      ]),
    );

    expect(page.cards.map((card) => [card.id, card.openForBid])).toEqual([
      ["b", true],
      ["d", true],
      ["a", false],
      ["c", false],
    ]);
  });

  it("shows season and size, type and player, Handle and city", () => {
    const page = buildSidePage(
      drill([jersey("a", "2011/12", { card: { playerLabel: "Henry", playerNumber: "12" } })]),
    );

    expect(page.cards[0]).toMatchObject({
      href: "/(tabs)/search/a",
      season: "11/12",
      size: "str. M",
      detail: "Hjemme, Henry 12",
      owner: "mads_k, København",
    });
  });

  it("leaves out what a jersey or its owner does not have", () => {
    const page = buildSidePage(
      drill([jersey("a", "2011/12", { type: "away", card: { ownerLocation: null } })]),
    );

    expect(page.cards[0]).toMatchObject({ detail: "Ude", owner: "mads_k" });
  });
});

describe("cardsForSeason", () => {
  const page = buildSidePage(
    drill([
      jersey("a", "2011/12"),
      jersey("b", "2005/06", open),
      jersey("c", "2011/12", { ...open, seasonId: "season-other-league" }),
    ]),
  );

  it("keeps every card on Alle", () => {
    expect(cardsForSeason(page, page.seasons[0]!.value).map((card) => card.id)).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  it("filters to the chosen season, open for bids still first", () => {
    expect(cardsForSeason(page, "2011/12").map((card) => card.id)).toEqual(["c", "a"]);
  });
});

describe("sideWishHref", () => {
  const jerseys = [jersey("a", "2011/12"), jersey("b", "2005/06")];

  it("fills in only the club on Alle", () => {
    const page = buildSidePage(drill(jerseys));

    expect(sideWishHref(page, page.seasons[0]!.value)).toEqual({
      pathname: "/wish",
      params: { clubId: CLUB_ID, sideLabel: "Arsenal" },
    });
  });

  it("adds the chosen season", () => {
    expect(sideWishHref(buildSidePage(drill(jerseys)), "2005/06")).toEqual({
      pathname: "/wish",
      params: {
        clubId: CLUB_ID,
        sideLabel: "Arsenal",
        seasonId: "season-2005/06",
        seasonLabel: "2005/06",
      },
    });
  });

  it("fills in the national team on its page", () => {
    const page = buildSidePage(drill([], "national_team"));

    expect(sideWishHref(page, page.seasons[0]!.value).params).toEqual({
      nationalTeamId: CLUB_ID,
      sideLabel: "Arsenal",
    });
  });
});
