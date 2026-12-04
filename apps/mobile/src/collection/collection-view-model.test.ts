import type { CollectionJersey } from "@kit/api-contract";
import { afterEach, describe, expect, it } from "vitest";
import {
  type CollectionFilters,
  filterCount,
  NO_COLLECTION_FILTERS,
} from "@/collection/collection-filter";
import {
  buildCollectionView,
  buildTile,
  COLLECTION_SORTS,
  type CollectionSort,
  collectionSummary,
  crestFilters,
  matchesSearch,
  samlingState,
  seasonStartYear,
  sideChips,
  tileStatus,
  toListRows,
} from "@/collection/collection-view-model";
import { copy, setLocale } from "@/locales";

let counter = 0;

function jersey(overrides: Partial<CollectionJersey> = {}): CollectionJersey {
  counter += 1;
  const id = `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
  return {
    id,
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

const FCK = { clubId: "club-f", clubLabel: "F.C. København" };
const AGF = { clubId: "club-g", clubLabel: "AGF" };
const AAB = { clubId: "club-aa", clubLabel: "Aalborg BK" };
const DENMARK = {
  clubId: null,
  clubLabel: null,
  nationalTeamId: "nt-dk",
  nationalTeamLabel: "Danmark",
};
const NO_SIDE = { clubId: null, clubLabel: null, nationalTeamId: null, nationalTeamLabel: null };

function build(
  jerseys: CollectionJersey[],
  options: {
    sideKey?: string | null;
    sort?: CollectionSort;
    query?: string;
    filters?: Partial<CollectionFilters>;
    newIds?: ReadonlySet<string>;
  } = {},
) {
  return buildCollectionView({
    jerseys,
    sideKey: options.sideKey ?? null,
    sort: options.sort ?? "newest",
    query: options.query ?? "",
    filters: { ...NO_COLLECTION_FILTERS, ...options.filters },
    newIds: options.newIds,
  });
}

function ids(view: ReturnType<typeof build>): string[] {
  return view.groups.flatMap((group) => group.tiles.map((tile) => tile.id));
}

afterEach(() => {
  setLocale("da");
});

describe("collectionSummary", () => {
  it("sums up jerseys, sides and the oldest season's start year", () => {
    const list = [
      jersey({ ...FCK, seasonLabel: "2015/16" }),
      jersey({ ...FCK, seasonLabel: "1998/99" }),
      jersey({ ...DENMARK, seasonLabel: "1992" }),
      jersey({ ...AGF, seasonLabel: "2023/24", private: true }),
    ];
    expect(collectionSummary(list)).toBe("4 trøjer · 3 hold · ældste fra 1992");
  });

  it("says trøje for one jersey", () => {
    expect(collectionSummary([jersey({ seasonLabel: "2006" })])).toBe(
      "1 trøje · 1 hold · ældste fra 2006",
    );
  });

  it("leaves out the oldest year when no season has a start year", () => {
    const list = [jersey({ seasonLabel: "Retro" }), jersey({ ...AGF, seasonLabel: "Retro" })];
    expect(collectionSummary(list)).toBe("2 trøjer · 2 hold");
  });

  it("counts only jerseys with a side as hold, and leaves hold out when there is none", () => {
    expect(collectionSummary([jersey({ ...NO_SIDE, seasonLabel: "2001/02" })])).toBe(
      "1 trøje · ældste fra 2001",
    );
  });

  it("is null for an empty collection", () => {
    expect(collectionSummary([])).toBeNull();
  });

  it("is English in the en step", () => {
    setLocale("en");
    expect(collectionSummary([jersey({ seasonLabel: "1998/99" })])).toBe(
      "1 jersey · 1 team · oldest from 1998",
    );
    expect(
      collectionSummary([
        jersey({ seasonLabel: "1998/99" }),
        jersey({ ...AGF, seasonLabel: "2001" }),
      ]),
    ).toBe("2 jerseys · 2 teams · oldest from 1998");
  });
});

describe("sideChips", () => {
  it("starts with Alle and the whole count, then sides with the most jerseys first", () => {
    const list = [
      jersey({ ...AGF }),
      jersey({ ...FCK, markUrl: "/marks/fck" }),
      jersey({ ...FCK }),
      jersey({ ...DENMARK, markUrl: "/marks/dk" }),
      jersey({ ...FCK }),
      jersey({ ...DENMARK }),
    ];
    expect(sideChips(list)).toEqual([
      { kind: "all", key: "all", label: "Alle", count: 6 },
      { kind: "side", key: "club-f", label: "F.C. København", count: 3, markUrl: "/marks/fck" },
      { kind: "side", key: "nt-dk", label: "Danmark", count: 2, markUrl: "/marks/dk" },
      { kind: "side", key: "club-g", label: "AGF", count: 1 },
    ]);
  });

  it("orders sides with equal counts by name, Danish collation", () => {
    const list = [
      jersey({ clubId: "club-ae", clubLabel: "Ærø IF" }),
      jersey({ ...AAB }),
      jersey({ clubId: "club-z", clubLabel: "Zulte" }),
      jersey({ ...AGF }),
    ];
    expect(sideChips(list).map((chip) => chip.label)).toEqual([
      "Alle",
      "AGF",
      "Zulte",
      "Ærø IF",
      "Aalborg BK",
    ]);
  });

  it("has a chip for a side with one jersey", () => {
    expect(sideChips([jersey({ ...AGF })])).toEqual([
      { kind: "all", key: "all", label: "Alle", count: 1 },
      { kind: "side", key: "club-g", label: "AGF", count: 1 },
    ]);
  });

  it("counts a jersey without a side under Alle only", () => {
    const chips = sideChips([jersey({ ...NO_SIDE }), jersey({ ...AGF })]);
    expect(chips.map((chip) => [chip.label, chip.count])).toEqual([
      ["Alle", 2],
      ["AGF", 1],
    ]);
  });

  it("is only Alle 0 for an empty collection", () => {
    expect(sideChips([])).toEqual([{ kind: "all", key: "all", label: "Alle", count: 0 }]);
  });
});

describe("matchesSearch", () => {
  const messi = jersey({
    clubId: "club-b",
    clubLabel: "FC Barcelona",
    seasonLabel: "2011/12",
    playerId: "p-10",
    playerLabel: "Lionel Messi",
    playerNumber: "10",
  });
  const fck = jersey({ ...FCK, seasonLabel: "1998/99" });
  const brondby = jersey({ clubLabel: "Brøndby IF" });

  it("matches everything for an empty or blank query", () => {
    expect(matchesSearch(messi, "")).toBe(true);
    expect(matchesSearch(messi, "   ")).toBe(true);
  });

  it("finds the side name, case-insensitive", () => {
    expect(matchesSearch(messi, "barcelona")).toBe(true);
    expect(matchesSearch(fck, "KØBENHAVN")).toBe(true);
    expect(matchesSearch(fck, "barcelona")).toBe(false);
  });

  it("finds the side name without the accents and Danish letters", () => {
    expect(matchesSearch(fck, "kobenhavn")).toBe(true);
    expect(matchesSearch(brondby, "brondby")).toBe(true);
    expect(matchesSearch(jersey({ clubLabel: "Malmö FF" }), "malmo")).toBe(true);
    expect(matchesSearch(jersey({ clubLabel: "Atlético Madrid" }), "ATLETICO")).toBe(true);
    expect(matchesSearch(jersey({ clubLabel: "Ærø IF" }), "aero")).toBe(true);
  });

  it("finds the season label, also its short print", () => {
    expect(matchesSearch(messi, "2011")).toBe(true);
    expect(matchesSearch(messi, "11/12")).toBe(true);
    expect(matchesSearch(fck, "2011")).toBe(false);
  });

  it("finds the player name and number", () => {
    expect(matchesSearch(messi, "messi")).toBe(true);
    expect(matchesSearch(messi, "lionel")).toBe(true);
    expect(matchesSearch(messi, "10")).toBe(true);
    expect(matchesSearch(fck, "messi")).toBe(false);
  });

  it("needs every word of the query to match somewhere", () => {
    expect(matchesSearch(messi, "messi 10")).toBe(true);
    expect(matchesSearch(messi, "barcelona 2011")).toBe(true);
    expect(matchesSearch(messi, "messi 1998")).toBe(false);
  });

  it("finds a national team", () => {
    expect(matchesSearch(jersey({ ...DENMARK }), "danmark")).toBe(true);
  });
});

describe("sorts", () => {
  const a = jersey({ ...FCK, seasonLabel: "2015/16" });
  const b = jersey({ ...AGF, seasonLabel: "2023/24" });
  const c = jersey({ ...AAB, seasonLabel: "1998/99" });
  const d = jersey({ ...FCK, seasonLabel: "2023/24" });
  const all = [a, b, c, d];

  it("lists the three sorts of the lock and their Danish names", () => {
    expect(COLLECTION_SORTS).toEqual(["newest", "oldestSeason", "sideAZ"]);
    expect(copy.collection.sorts).toEqual({
      newest: "Nyeste",
      oldestSeason: "Ældste sæson",
      sideAZ: "Hold A–Å",
    });
  });

  it("Nyeste keeps the API order, latest added first", () => {
    expect(ids(build(all, { sort: "newest" }))).toEqual([a.id, b.id, c.id, d.id]);
  });

  it("Ældste sæson sorts by start year, stable on ties", () => {
    expect(ids(build(all, { sort: "oldestSeason" }))).toEqual([c.id, a.id, b.id, d.id]);
  });

  it("Ældste sæson puts a label without a start year last", () => {
    const odd = jersey({ seasonLabel: "Retro" });
    expect(ids(build([odd, a, c], { sort: "oldestSeason" }))).toEqual([c.id, a.id, odd.id]);
  });

  it("Hold A–Å groups sides with Danish collation (Aa counts as Å), API order inside a side", () => {
    const view = build(all, { sort: "sideAZ" });
    expect(view.groups.map((group) => group.label)).toEqual([
      "AGF",
      "F.C. København",
      "Aalborg BK",
    ]);
    expect(ids(view)).toEqual([b.id, a.id, d.id, c.id]);
  });

  it("Hold A–Å keeps two sides with the same name apart, in API order", () => {
    const one = jersey({ clubId: "club-1", clubLabel: "Nordsjælland" });
    const two = jersey({ clubId: "club-2", clubLabel: "Nordsjælland" });
    const view = build([two, one], { sort: "sideAZ" });
    expect(view.groups.map((group) => group.key)).toEqual(["club-2", "club-1"]);
  });

  it("has one group without a heading outside Hold A–Å", () => {
    for (const sort of ["newest", "oldestSeason"] as const) {
      const view = build(all, { sort });
      expect(view.groups).toHaveLength(1);
      expect(view.groups[0]).toMatchObject({ label: null, count: 4 });
    }
  });
});

describe("new jerseys", () => {
  const old = jersey({ ...FCK, seasonLabel: "1998/99" });
  const fresh = jersey({ ...AGF, seasonLabel: "2023/24" });
  const newIds = new Set([fresh.id]);

  it("come first in every flat sort", () => {
    expect(ids(build([old, fresh], { sort: "newest", newIds }))).toEqual([fresh.id, old.id]);
    expect(ids(build([old, fresh], { sort: "oldestSeason", newIds }))).toEqual([fresh.id, old.id]);
  });

  it("come first inside their side in Hold A–Å", () => {
    const freshFck = jersey({ ...FCK });
    const view = build([old, freshFck], { sort: "sideAZ", newIds: new Set([freshFck.id]) });
    expect(ids(view)).toEqual([freshFck.id, old.id]);
  });

  it("keep the sort without new jerseys", () => {
    expect(ids(build([old, fresh], { sort: "oldestSeason" }))).toEqual([old.id, fresh.id]);
  });
});

describe("tileStatus", () => {
  const none = new Set<string>();

  it("is Ny for a jersey from the latest hang-up, before anything else", () => {
    const item = jersey({ unansweredBidCount: 2 });
    expect(tileStatus(item, new Set([item.id]))).toEqual({ kind: "new", label: "Ny" });
  });

  it("is N bud while bids wait", () => {
    expect(tileStatus(jersey({ unansweredBidCount: 3 }), none)).toEqual({
      kind: "bids",
      label: "3 bud",
    });
  });

  it("is Mangler sæson, then Mangler hold, from the data", () => {
    expect(tileStatus(jersey({ seasonLabel: "", ...NO_SIDE }), none)).toEqual({
      kind: "missingSeason",
      label: "Mangler sæson",
    });
    expect(tileStatus(jersey({ ...NO_SIDE }), none)).toEqual({
      kind: "missingSide",
      label: "Mangler hold",
    });
  });

  it("ranks bids over missing data", () => {
    expect(tileStatus(jersey({ seasonLabel: "", unansweredBidCount: 1 }), none)?.kind).toBe("bids");
  });

  it("is null for a complete jersey without bids, also when open for bids", () => {
    expect(tileStatus(jersey(), none)).toBeNull();
    expect(tileStatus(jersey({ biddingEnabled: true, unansweredBidCount: 0 }), none)).toBeNull();
    expect(tileStatus(jersey({ unansweredBidCount: undefined }), none)).toBeNull();
  });
});

describe("tiles", () => {
  const first = (overrides: Partial<CollectionJersey>, newIds?: ReadonlySet<string>) =>
    build([jersey(overrides)], { newIds }).groups[0]?.tiles[0];

  it("carries side, short season and player with number", () => {
    expect(
      first({ ...FCK, seasonLabel: "2011/12", playerLabel: "Henry", playerNumber: "12" }),
    ).toMatchObject({ club: "F.C. København", season: "11/12", detail: "Henry 12" });
  });

  it("uses the national team when there is no club, and keeps a one-year season", () => {
    expect(first({ ...DENMARK, seasonLabel: "2006" })).toMatchObject({
      club: "Danmark",
      season: "2006",
    });
  });

  it("has no second line without a player", () => {
    expect(first({ playerLabel: null, playerNumber: null })?.detail).toBeUndefined();
    expect(first({ playerLabel: "Zeca" })?.detail).toBe("Zeca");
  });

  it("shows the one status pill and its kind", () => {
    expect(first({ unansweredBidCount: 3 })).toMatchObject({ pill: "3 bud", status: "bids" });
    expect(first({})).toMatchObject({ pill: undefined, status: undefined });
    const fresh = jersey({ unansweredBidCount: 3 });
    expect(build([fresh], { newIds: new Set([fresh.id]) }).groups[0]?.tiles[0]).toMatchObject({
      pill: "Ny",
      status: "new",
    });
    // Outside Samling's grid a tile has no Ny.
    expect(buildTile(fresh)).toMatchObject({ pill: "3 bud", status: "bids" });
  });

  it("shows – in the season slot when the season is missing", () => {
    expect(first({ seasonLabel: "" })).toMatchObject({ season: "–", pill: "Mangler sæson" });
  });

  it("marks a private jersey, also while bids wait, and one Staff hid", () => {
    expect(first({ private: true, unansweredBidCount: 1 })).toMatchObject({
      isPrivate: true,
      pill: "1 bud",
    });
    expect(first({ hiddenByStaff: true })?.isPrivate).toBe(true);
    expect(first({ hiddenByStaff: false })?.isPrivate).toBe(false);
  });

  it("carries the crest mark when the API serves one", () => {
    expect(first({ markUrl: "/v1/collection/marks/club/a" })?.markUrl).toBe(
      "/v1/collection/marks/club/a",
    );
    expect(first({})?.markUrl).toBeUndefined();
  });
});

describe("buildCollectionView", () => {
  const fckOld = jersey({ ...FCK, seasonLabel: "1998/99", type: "away", biddingEnabled: true });
  const fckNew = jersey({ ...FCK, seasonLabel: "2023/24", type: "home" });
  const dk = jersey({ ...DENMARK, seasonLabel: "1992", type: "away", signed: true });
  const all = [fckOld, fckNew, dk];

  it("shows everything with no search, filter or side, and counts it", () => {
    const view = build(all);
    expect(ids(view)).toEqual([fckOld.id, fckNew.id, dk.id]);
    expect(view.count).toBe(3);
    expect(view.noResult).toBeNull();
  });

  it("applies the filters", () => {
    expect(ids(build(all, { filters: { types: ["away"] } }))).toEqual([fckOld.id, dk.id]);
    expect(ids(build(all, { filters: { types: ["away"], decades: [1990] } }))).toEqual([
      fckOld.id,
      dk.id,
    ]);
    expect(ids(build(all, { filters: { showOnly: ["openForBids", "signed"] } }))).toEqual([
      fckOld.id,
      dk.id,
    ]);
  });

  it("applies search together with the filters", () => {
    const view = build(all, { query: "kobenhavn", filters: { types: ["away"] } });
    expect(ids(view)).toEqual([fckOld.id]);
    expect(view.count).toBe(1);
  });

  it("hands the searched side, before filters, to the live count of a filter draft", () => {
    const view = build(all, { query: "kobenhavn", filters: { types: ["away"] } });
    expect(view.beforeFilters.map((item) => item.id)).toEqual([fckOld.id, fckNew.id]);
    expect(filterCount(view.beforeFilters, { ...NO_COLLECTION_FILTERS, types: ["home"] })).toBe(1);
    expect(build(all, { sideKey: "nt-dk" }).beforeFilters.map((item) => item.id)).toEqual([dk.id]);
  });

  it("narrows to one side under its name", () => {
    const view = build(all, { sideKey: "club-f" });
    expect(view.sideKey).toBe("club-f");
    expect(view.groups).toEqual([
      expect.objectContaining({ label: "F.C. København", count: 2, filtered: true }),
    ]);
  });

  it("falls back to every jersey when the chosen side has left the collection", () => {
    const view = build(all, { sideKey: "club-gone" });
    expect(view.sideKey).toBeNull();
    expect(view.count).toBe(3);
  });

  it("says nothing was found when search or filters match nothing", () => {
    const filtered = build(all, { filters: { types: ["gk"] } });
    expect(filtered.groups).toEqual([]);
    expect(filtered.count).toBe(0);
    expect(filtered.noResult).toEqual({ title: "Ingen trøjer fundet" });
    expect(build(all, { query: "messi" }).noResult?.title).toBe("Ingen trøjer fundet");
    expect(build(all, { sideKey: "club-f", query: "messi" }).noResult?.title).toBe(
      "Ingen F.C. København-trøjer fundet",
    );
    expect(copy.collection.noResult.showAll).toBe("Vis alle trøjer");
  });

  it("has no groups and no no-result line for an empty collection", () => {
    const view = build([], { filters: { types: ["home"] } });
    expect(view.groups).toEqual([]);
    expect(view.count).toBe(0);
    expect(view.noResult).toBeNull();
  });
});

describe("crestFilters (Profil's crest row)", () => {
  it("has one crest per side, in the order the collection first names them", () => {
    const list = [
      jersey({ ...FCK }),
      jersey({ ...DENMARK, markUrl: "/marks/dk" }),
      jersey({ ...FCK, markUrl: "/marks/fck" }),
    ];
    expect(crestFilters(list)).toEqual([
      { key: "club-f", name: "F.C. København", markUrl: "/marks/fck" },
      { key: "nt-dk", name: "Danmark", markUrl: "/marks/dk" },
    ]);
  });
});

describe("seasonStartYear", () => {
  it("is the leading four digits", () => {
    expect(seasonStartYear("2023/24")).toBe(2023);
    expect(seasonStartYear("2010")).toBe(2010);
    expect(seasonStartYear("Retro")).toBeNull();
    expect(seasonStartYear("23/24")).toBeNull();
  });
});

describe("samlingState", () => {
  const state = (input: Partial<Parameters<typeof samlingState>[0]>) =>
    samlingState({ loading: false, loadFailed: false, jerseyCount: 0, ...input });

  it("is loading until the first answer", () => {
    expect(state({ loading: true })).toBe("loading");
  });

  it("is empty only when the collection answered with nothing", () => {
    expect(state({})).toBe("empty");
  });

  it("never calls a failed fetch an empty collection", () => {
    expect(state({ loadFailed: true })).toBe("error");
  });

  it("keeps the jerseys it already has when a refresh fails", () => {
    expect(state({ loadFailed: true, jerseyCount: 3 })).toBe("grid");
  });
});

describe("toListRows", () => {
  it("puts tiles two to a row with no headings outside Hold A–Å", () => {
    const rows = toListRows(build([jersey(), jersey(), jersey()]).groups, 2);
    expect(rows.map((row) => row.kind)).toEqual(["row", "row"]);
    expect(rows[0]?.kind === "row" && rows[0].tiles).toHaveLength(2);
    expect(rows[1]?.kind === "row" && rows[1].tiles).toHaveLength(1);
  });

  it("starts a new row under every heading in Hold A–Å", () => {
    const list = [jersey({ ...FCK }), jersey({ ...AGF }), jersey({ ...FCK })];
    const rows = toListRows(build(list, { sort: "sideAZ" }).groups, 2);
    expect(rows.map((row) => row.kind)).toEqual(["heading", "row", "heading", "row"]);
    expect(rows[0]).toMatchObject({ kind: "heading", label: "AGF", count: 1 });
    expect(rows[2]).toMatchObject({ kind: "heading", label: "F.C. København", count: 2 });
  });

  it("gives every row a unique key", () => {
    const list = [jersey({ ...FCK }), jersey({ ...AGF }), jersey({ ...FCK }), jersey({ ...AGF })];
    const keys = toListRows(build(list, { sort: "sideAZ" }).groups, 2).map((row) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
