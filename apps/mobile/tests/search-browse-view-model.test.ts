import type { CollectionDiscoverCatalogDrill, CollectionDiscoverJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import {
  collectorCaption,
  collectorTabs,
  drillHeading,
  drillTiles,
  kitWishOffer,
  moderationConfirm,
  wishFormHref,
} from "../src/search/browse-view-model";

const CLUB_ID = "11111111-1111-4111-8111-111111111111";
const SEASON_ID = "55555555-5555-4555-8555-555555555555";
const KIT_ID = "99999999-9999-4999-8999-999999999999";

function jersey(overrides: Partial<CollectionDiscoverJersey> = {}) {
  // SAFETY: the fixture sets every field the view-model reads.
  return {
    id: "a",
    clubId: CLUB_ID,
    seasonId: SEASON_ID,
    type: "away",
    clubLabel: "Juventus",
    seasonLabel: "15/16",
    ownerHandle: "mads",
    size: "m",
    photos: [{ id: "p1", photoUrl: "/photos/p1.jpg", role: "front" }],
    ...overrides,
  } as CollectionDiscoverJersey;
}

function drill(
  kind: CollectionDiscoverCatalogDrill["kind"],
  jerseys: CollectionDiscoverJersey[],
  title = "Juventus",
): CollectionDiscoverCatalogDrill {
  return { kind, id: KIT_ID, title, count: jerseys.length, jerseys };
}

describe("drillHeading", () => {
  it("shows a club or national team with its mark and the jersey count", () => {
    expect(drillHeading("club", drill("club", [jersey()]), "Klub")).toEqual({
      title: "Juventus",
      caption: "1 trøje",
      season: null,
      crest: { path: `/v1/collection/marks/club/${CLUB_ID}`, name: "Juventus" },
    });
  });

  it("finds the mark of a club page even when it lists nothing", () => {
    expect(drillHeading("national_team", drill("national_team", []), "Landshold", KIT_ID)).toEqual({
      title: "Juventus",
      caption: "0 trøjer",
      season: null,
      crest: { path: `/v1/collection/marks/national_team/${KIT_ID}`, name: "Juventus" },
    });
  });

  it("shows a player with no mark", () => {
    const heading = drillHeading(
      "player",
      drill("player", [jersey(), jersey({ id: "b" })], "Lionel Messi"),
      "Spiller",
    );

    expect(heading).toMatchObject({ title: "Lionel Messi", caption: "2 trøjer", crest: null });
  });

  it("shows a kit as its side, type and season", () => {
    const heading = drillHeading("kit", drill("kit", [jersey()], "Juventus 15/16 Ude"), "Kit");

    expect(heading).toEqual({
      title: "Juventus",
      caption: "Ude",
      season: "15/16",
      crest: { path: `/v1/collection/marks/club/${CLUB_ID}`, name: "Juventus" },
    });
  });

  it("falls back to the route's label while loading and for a kit nobody has", () => {
    expect(drillHeading("kit", null, "Juventus 15/16 Ude")).toEqual({
      title: "Juventus 15/16 Ude",
      caption: null,
      season: null,
      crest: null,
    });
    expect(drillHeading("kit", drill("kit", [], "Juventus 15/16 Ude"), "Kit")).toMatchObject({
      title: "Juventus 15/16 Ude",
      caption: "0 trøjer",
    });
  });
});

describe("drillTiles", () => {
  it("keeps the kit type as the second line, except on the kit page where the header says it", () => {
    expect(drillTiles("club", [jersey()])[0]?.detail).toBe("Ude");
    expect(drillTiles("kit", [jersey()])[0]).not.toHaveProperty("detail");
  });
});

describe("kitWishOffer", () => {
  it("offers a wish when no copy is open for bid, and counts the Collectors who have it", () => {
    const jerseys = [jersey(), jersey({ id: "b" }), jersey({ id: "c", ownerHandle: "sofie" })];

    expect(kitWishOffer(drill("kit", jerseys), new Set(["elsewhere"]))).toEqual({
      body: "2 samlere har den.",
      facets: { clubId: CLUB_ID, seasonId: SEASON_ID, type: "away" },
    });
    expect(kitWishOffer(drill("kit", [jersey()]), new Set())?.body).toBe("1 samler har den.");
  });

  it("offers nothing while a copy is open for bid, or while that is unknown", () => {
    expect(kitWishOffer(drill("kit", [jersey()]), new Set(["a"]))).toBeNull();
    expect(kitWishOffer(drill("kit", [jersey()]), null)).toBeNull();
  });

  it("only offers a wish on a kit page", () => {
    expect(kitWishOffer(drill("club", [jersey()]), new Set())).toBeNull();
  });

  it("still offers it for a kit nobody has, with no facets to fill in", () => {
    expect(kitWishOffer(drill("kit", []), new Set())).toEqual({
      body: "Ingen samlere har den endnu.",
      facets: {},
    });
  });
});

describe("wishFormHref", () => {
  it("opens Nyt ønske with the facets of the kit", () => {
    expect(wishFormHref({ clubId: CLUB_ID, seasonId: SEASON_ID, type: "away" })).toEqual({
      pathname: "/wish",
      params: { clubId: CLUB_ID, seasonId: SEASON_ID, type: "away" },
    });
  });
});

describe("a Collector's page", () => {
  it("reads city and visible jerseys under the handle", () => {
    expect(collectorCaption("København", 38)).toBe("København, 38 trøjer");
    expect(collectorCaption(null, 1)).toBe("1 trøje");
  });

  it("splits the jerseys into Alle and Åbne for bud", () => {
    const jerseys = [jersey(), jersey({ id: "b" })];

    expect(collectorTabs(jerseys, new Set(["b", "z"]))).toEqual({
      all: { label: "Alle 2", jerseys },
      openForBid: { label: "Åbne for bud 1", jerseys: [jerseys[1]] },
    });
  });

  it("has no Åbne for bud tab while that is unknown", () => {
    expect(collectorTabs([jersey()], null).openForBid).toBeNull();
  });
});

describe("moderationConfirm", () => {
  it("asks before reporting and before blocking, naming the Collector", () => {
    expect(moderationConfirm("report", "mads_k")).toEqual({
      title: "Rapportér mads_k?",
      consequence: "KitCollective får besked.",
      confirmLabel: "Rapportér",
    });
    expect(moderationConfirm("block", "mads_k")).toEqual({
      title: "Blokér mads_k?",
      consequence: "I ser ikke længere hinandens trøjer, og jeres samtale skjules.",
      confirmLabel: "Blokér",
    });
  });
});
