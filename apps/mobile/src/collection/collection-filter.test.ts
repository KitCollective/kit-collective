import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import {
  activeFilters,
  COLLECTION_DECADES,
  COLLECTION_FILTER_TYPES,
  COLLECTION_SHOW_ONLY,
  type CollectionFilters,
  decadeOf,
  filterCount,
  hasFilters,
  isMissingSeason,
  isMissingSide,
  matchesFilters,
  NO_COLLECTION_FILTERS,
  showOnlyOptions,
  toggleFilter,
} from "@/collection/collection-filter";
import { copy } from "@/locales";

let counter = 0;

function jersey(overrides: Partial<CollectionJersey> = {}): CollectionJersey {
  counter += 1;
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`,
    clubId: "club-a",
    nationalTeamId: null,
    seasonId: "season-1",
    countryId: "country-1",
    leagueId: null,
    catalogKitId: null,
    type: "home",
    size: "m",
    condition: 7,
    countryLabel: "Danmark",
    leagueLabel: null,
    clubLabel: "Brøndby IF",
    nationalTeamLabel: null,
    seasonLabel: "2023/24",
    squadPlayers: [],
    photos: [],
    biddingEnabled: false,
    private: false,
    ...overrides,
  };
}

const filters = (partial: Partial<CollectionFilters>): CollectionFilters => ({
  ...NO_COLLECTION_FILTERS,
  ...partial,
});

describe("filter options", () => {
  it("offers the four decades, four types and four Vis kun options of the lock, in order", () => {
    expect(COLLECTION_DECADES).toEqual([1990, 2000, 2010, 2020]);
    expect(COLLECTION_FILTER_TYPES).toEqual(["home", "away", "third", "gk"]);
    expect(COLLECTION_SHOW_ONLY).toEqual(["openForBids", "playerPrint", "signed", "missingData"]);
  });

  it("names them in Danish", () => {
    expect(COLLECTION_DECADES.map((decade) => copy.collection.filter.decade(decade))).toEqual([
      "90’erne",
      "00’erne",
      "10’erne",
      "20’erne",
    ]);
    expect(copy.collection.filter.types).toEqual({
      home: "Hjemme",
      away: "Ude",
      third: "Tredje",
      gk: "Målmand",
    });
    expect(copy.collection.filter.showOnly).toEqual({
      openForBids: "Åben for bud",
      playerPrint: "Med spillertryk",
      signed: "Signeret",
      missingData: "Mangler data",
    });
    expect(copy.collection.filter.title).toBe("Filtrér");
    expect(copy.collection.filter.reset).toBe("Nulstil");
    expect(copy.collection.filter.show(12)).toBe("Vis 12 trøjer");
    expect(copy.collection.filter.show(1)).toBe("Vis 1 trøje");
  });
});

describe("decadeOf", () => {
  it("is the decade of the season's start year", () => {
    expect(decadeOf("1998/99")).toBe(1990);
    expect(decadeOf("2000/01")).toBe(2000);
    expect(decadeOf("2009/10")).toBe(2000);
    expect(decadeOf("2010")).toBe(2010);
    expect(decadeOf("2023/24")).toBe(2020);
  });

  it("is null without a start year", () => {
    expect(decadeOf("Retro")).toBeNull();
    expect(decadeOf("")).toBeNull();
  });
});

describe("matchesFilters", () => {
  it("lets everything through with no filter", () => {
    expect(matchesFilters(jersey(), NO_COLLECTION_FILTERS)).toBe(true);
    expect(hasFilters(NO_COLLECTION_FILTERS)).toBe(false);
  });

  it("filters by decade from the season's start year", () => {
    const nineties = filters({ decades: [1990] });
    expect(matchesFilters(jersey({ seasonLabel: "1998/99" }), nineties)).toBe(true);
    expect(matchesFilters(jersey({ seasonLabel: "2000/01" }), nineties)).toBe(false);
    expect(matchesFilters(jersey({ seasonLabel: "Retro" }), nineties)).toBe(false);
    // A season outside the four decades matches none of them.
    expect(matchesFilters(jersey({ seasonLabel: "1986/87" }), nineties)).toBe(false);
  });

  it("filters by type", () => {
    const keepers = filters({ types: ["gk"] });
    expect(matchesFilters(jersey({ type: "gk" }), keepers)).toBe(true);
    expect(matchesFilters(jersey({ type: "home" }), keepers)).toBe(false);
    expect(matchesFilters(jersey({ type: "fourth" }), keepers)).toBe(false);
  });

  it("filters Åben for bud, Med spillertryk and Signeret", () => {
    const open = filters({ showOnly: ["openForBids"] });
    expect(matchesFilters(jersey({ biddingEnabled: true }), open)).toBe(true);
    expect(matchesFilters(jersey({ biddingEnabled: false }), open)).toBe(false);

    const print = filters({ showOnly: ["playerPrint"] });
    expect(matchesFilters(jersey({ playerId: "p-1", playerLabel: "Zeca" }), print)).toBe(true);
    expect(matchesFilters(jersey({ playerId: null }), print)).toBe(false);
    expect(matchesFilters(jersey({}), print)).toBe(false);

    const signed = filters({ showOnly: ["signed"] });
    expect(matchesFilters(jersey({ signed: true }), signed)).toBe(true);
    expect(matchesFilters(jersey({ signed: false }), signed)).toBe(false);
    expect(matchesFilters(jersey({}), signed)).toBe(false);
  });

  it("takes Mangler data from the data: a missing season or a missing side", () => {
    const missing = filters({ showOnly: ["missingData"] });
    expect(matchesFilters(jersey(), missing)).toBe(false);
    expect(matchesFilters(jersey({ seasonLabel: " " }), missing)).toBe(true);
    expect(matchesFilters(jersey({ clubId: null, clubLabel: null }), missing)).toBe(true);
  });

  it("ORs the values inside one group", () => {
    const either = filters({ types: ["home", "away"] });
    expect(matchesFilters(jersey({ type: "home" }), either)).toBe(true);
    expect(matchesFilters(jersey({ type: "away" }), either)).toBe(true);
    expect(matchesFilters(jersey({ type: "third" }), either)).toBe(false);

    const openOrSigned = filters({ showOnly: ["openForBids", "signed"] });
    expect(matchesFilters(jersey({ signed: true }), openOrSigned)).toBe(true);
    expect(matchesFilters(jersey({ biddingEnabled: true }), openOrSigned)).toBe(true);
  });

  it("ANDs the groups together", () => {
    const awayIn90s = filters({ decades: [1990], types: ["away"] });
    expect(matchesFilters(jersey({ seasonLabel: "1995/96", type: "away" }), awayIn90s)).toBe(true);
    expect(matchesFilters(jersey({ seasonLabel: "1995/96", type: "home" }), awayIn90s)).toBe(false);
    expect(matchesFilters(jersey({ seasonLabel: "2015/16", type: "away" }), awayIn90s)).toBe(false);
  });
});

describe("isMissingSeason and isMissingSide", () => {
  it("is false for every jersey the save rule allows today", () => {
    expect(isMissingSeason(jersey())).toBe(false);
    expect(isMissingSide(jersey())).toBe(false);
    expect(isMissingSide(jersey({ clubId: null, nationalTeamId: "nt-dk" }))).toBe(false);
  });

  it("is true when the data lacks it", () => {
    expect(isMissingSeason(jersey({ seasonLabel: "" }))).toBe(true);
    expect(isMissingSide(jersey({ clubId: null, nationalTeamId: null }))).toBe(true);
  });
});

describe("filterCount", () => {
  const list = [
    jersey({ type: "home", seasonLabel: "1998/99" }),
    jersey({ type: "away", seasonLabel: "1999/00", biddingEnabled: true }),
    jersey({ type: "away", seasonLabel: "2023/24" }),
  ];

  it("is the live count behind Vis N trøjer", () => {
    expect(filterCount(list, NO_COLLECTION_FILTERS)).toBe(3);
    expect(filterCount(list, filters({ types: ["away"] }))).toBe(2);
    expect(filterCount(list, filters({ types: ["away"], decades: [1990] }))).toBe(1);
  });

  it("is zero for a filter that matches nothing, and for an empty collection", () => {
    expect(filterCount(list, filters({ types: ["gk"] }))).toBe(0);
    expect(filterCount([], filters({ types: ["home"] }))).toBe(0);
  });
});

describe("toggleFilter", () => {
  it("adds a value and removes it again", () => {
    const on = toggleFilter(NO_COLLECTION_FILTERS, { group: "type", value: "away" });
    expect(on.types).toEqual(["away"]);
    expect(toggleFilter(on, { group: "type", value: "away" })).toEqual(NO_COLLECTION_FILTERS);
  });

  it("keeps the option order whatever the tap order", () => {
    const later = toggleFilter(NO_COLLECTION_FILTERS, { group: "decade", value: 2020 });
    expect(toggleFilter(later, { group: "decade", value: 1990 }).decades).toEqual([1990, 2020]);
  });

  it("does not change the filters it was given", () => {
    const before = filters({ showOnly: ["signed"] });
    toggleFilter(before, { group: "showOnly", value: "openForBids" });
    expect(before.showOnly).toEqual(["signed"]);
  });
});

describe("activeFilters", () => {
  it("is empty with no filter", () => {
    expect(activeFilters(NO_COLLECTION_FILTERS)).toEqual([]);
  });

  it("lists each active value with its label, groups in the sheet's order", () => {
    const active = activeFilters(
      filters({ showOnly: ["signed"], types: ["away"], decades: [2000] }),
    );
    expect(active.map((filter) => filter.label)).toEqual(["00’erne", "Ude", "Signeret"]);
    expect(new Set(active.map((filter) => filter.key)).size).toBe(3);
  });

  it("removes one value through its chip", () => {
    const set = filters({ types: ["home", "away"], showOnly: ["signed"] });
    const away = activeFilters(set).find((filter) => filter.label === "Ude");
    expect(away).toBeDefined();
    if (away) {
      expect(toggleFilter(set, away)).toEqual(filters({ types: ["home"], showOnly: ["signed"] }));
    }
  });

  it("names the chip's remove action for a screen reader", () => {
    expect(copy.collection.filter.remove("Ude")).toBe("Fjern filter Ude");
  });
});

describe("showOnlyOptions", () => {
  const list = [
    jersey({ biddingEnabled: true }),
    jersey({ biddingEnabled: true, signed: true }),
    jersey({ playerId: "p-1" }),
  ];

  it("counts each Vis kun option on its own, chosen or not", () => {
    expect(showOnlyOptions(list, filters({ showOnly: ["signed"] }))).toEqual([
      { value: "openForBids", label: "Åben for bud", count: 2, selected: false },
      { value: "playerPrint", label: "Med spillertryk", count: 1, selected: false },
      { value: "signed", label: "Signeret", count: 1, selected: true },
    ]);
  });

  it("leaves Mangler data out while no jersey lacks data, and shows it when one does", () => {
    expect(
      showOnlyOptions(list, NO_COLLECTION_FILTERS).map((option) => option.value),
    ).not.toContain("missingData");
    const withGap = [...list, jersey({ clubId: null, nationalTeamId: null })];
    expect(showOnlyOptions(withGap, NO_COLLECTION_FILTERS).at(-1)).toEqual({
      value: "missingData",
      label: "Mangler data",
      count: 1,
      selected: false,
    });
  });

  it("keeps a chosen Mangler data so it can be turned off", () => {
    expect(
      showOnlyOptions(list, filters({ showOnly: ["missingData"] })).map((option) => option.value),
    ).toContain("missingData");
  });
});
