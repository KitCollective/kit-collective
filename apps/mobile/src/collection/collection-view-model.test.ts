import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import {
  buildCollectionView,
  COLLECTION_SORTS,
  COLLECTION_VIEWS,
  crestFilters,
  samlingState,
  seasonStartYear,
  toListRows,
} from "@/collection/collection-view-model";
import { copy } from "@/locales";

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

function build(
  jerseys: CollectionJersey[],
  options: {
    teamKey?: string | null;
    view?: "all" | "open" | "bids" | "private";
    sort?: "latest" | "club" | "seasonNewest" | "seasonOldest";
  } = {},
) {
  return buildCollectionView({
    jerseys,
    teamKey: options.teamKey ?? null,
    view: options.view ?? "all",
    sort: options.sort ?? "latest",
  });
}

function ids(view: ReturnType<typeof build>): string[] {
  return view.groups.flatMap((group) => group.tiles.map((tile) => tile.id));
}

describe("crest filters", () => {
  it("has one crest per club and national team, in the order the collection first names them", () => {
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

  it("is empty for an empty collection", () => {
    expect(crestFilters([])).toEqual([]);
  });
});

describe("filtering by crest", () => {
  const fck = jersey({ ...FCK, seasonLabel: "2015/16" });
  const dk = jersey({ ...DENMARK, seasonLabel: "2006" });
  const fckPrivate = jersey({ ...FCK, seasonLabel: "2023/24", private: true });
  const all = [fck, dk, fckPrivate];

  it("shows one team under its name with the count of what is shown", () => {
    const view = build(all, { teamKey: "club-f" });
    expect(view.groups).toHaveLength(1);
    expect(view.groups[0]).toMatchObject({ label: "F.C. København", count: 2, filtered: true });
    expect(ids(view)).toEqual([fck.id, fckPrivate.id]);
  });

  it("filters a national team", () => {
    expect(ids(build(all, { teamKey: "nt-dk" }))).toEqual([dk.id]);
  });

  it("lets the count follow the view as well as the crest", () => {
    const view = build(all, { teamKey: "club-f", view: "private" });
    expect(view.groups[0]?.count).toBe(1);
    expect(view.viewCounts).toEqual({ all: 2, open: 0, bids: 0, private: 1 });
  });

  it("keeps the sort inside one team, also club sort", () => {
    const view = build(all, { teamKey: "club-f", sort: "seasonNewest" });
    expect(ids(view)).toEqual([fckPrivate.id, fck.id]);
    expect(build(all, { teamKey: "club-f", sort: "club" }).groups).toHaveLength(1);
  });

  it("falls back to every jersey when the chosen team has left the collection", () => {
    const view = build(all, { teamKey: "club-gone" });
    expect(view.teamKey).toBeNull();
    expect(ids(view)).toEqual([fck.id, dk.id, fckPrivate.id]);
  });
});

describe("a filter with no result", () => {
  const fck = jersey({ ...FCK });
  const dk = jersey({ ...DENMARK, private: true });
  const title = (options: Parameters<typeof build>[1]) => build([fck, dk], options).noResult?.title;

  it("names the view and the team", () => {
    expect(title({ teamKey: "club-f", view: "private" })).toBe(
      "Ingen private F.C. København-trøjer",
    );
    expect(title({ teamKey: "club-f", view: "open" })).toBe(
      "Ingen F.C. København-trøjer åbne for bud",
    );
    expect(title({ teamKey: "club-f", view: "bids" })).toBe("Ingen F.C. København-trøjer med bud");
  });

  it("names only the view without a team", () => {
    expect(title({ view: "open" })).toBe("Ingen trøjer åbne for bud");
    expect(title({ view: "bids" })).toBe("Ingen trøjer med bud");
    expect(build([fck], { view: "private" }).noResult?.title).toBe("Ingen private trøjer");
  });

  it("is absent while something is shown, or while the collection is empty", () => {
    expect(build([fck, dk]).noResult).toBeNull();
    expect(build([], { view: "private" }).noResult).toBeNull();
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

describe("views", () => {
  const plain = jersey({ ...FCK });
  const open = jersey({ ...FCK, biddingEnabled: true });
  const withBids = jersey({ ...AGF, biddingEnabled: true, unansweredBidCount: 2 });
  const priv = jersey({ ...AGF, private: true });
  const all = [plain, open, withBids, priv];

  it("lists the four views and their Danish names", () => {
    expect(COLLECTION_VIEWS).toEqual(["all", "open", "bids", "private"]);
    expect(copy.collection.views).toEqual({
      all: "Alle",
      open: "Åbne for bud",
      bids: "Med bud",
      private: "Private",
    });
  });

  it("counts every view over the list", () => {
    expect(build(all).viewCounts).toEqual({ all: 4, open: 2, bids: 1, private: 1 });
  });

  it("filters by each view", () => {
    expect(ids(build(all, { view: "all" }))).toEqual([plain.id, open.id, withBids.id, priv.id]);
    expect(ids(build(all, { view: "open" }))).toEqual([open.id, withBids.id]);
    expect(ids(build(all, { view: "bids" }))).toEqual([withBids.id]);
    expect(ids(build(all, { view: "private" }))).toEqual([priv.id]);
  });

  it("treats a missing bid count as zero", () => {
    const view = build(
      [jersey({ unansweredBidCount: undefined }), jersey({ unansweredBidCount: 0 })],
      { view: "bids" },
    );
    expect(view.viewCounts.bids).toBe(0);
    expect(ids(view)).toEqual([]);
  });
});

describe("sorts", () => {
  const a = jersey({ ...FCK, seasonLabel: "2015/16" });
  const b = jersey({ ...AGF, seasonLabel: "2023/24" });
  const c = jersey({ ...AAB, seasonLabel: "1998/99" });
  const d = jersey({ ...FCK, seasonLabel: "2023/24" });
  const all = [a, b, c, d];

  it("lists the four sorts and their Danish names", () => {
    expect(COLLECTION_SORTS).toEqual(["latest", "club", "seasonNewest", "seasonOldest"]);
    expect(copy.collection.sorts).toEqual({
      latest: "Senest tilføjet",
      club: "Klub A–Å",
      seasonNewest: "Sæson nyeste først",
      seasonOldest: "Sæson ældste først",
    });
  });

  it("latest added keeps the API order", () => {
    expect(ids(build(all, { sort: "latest" }))).toEqual([a.id, b.id, c.id, d.id]);
  });

  it("club A–Å orders groups with Danish collation (Aa counts as Å) and keeps API order inside a club", () => {
    const view = build(all, { sort: "club" });
    expect(view.groups.map((group) => group.label)).toEqual([
      "AGF",
      "F.C. København",
      "Aalborg BK",
    ]);
    expect(ids(view)).toEqual([b.id, a.id, d.id, c.id]);
  });

  it("sorts Danish letters after Z in club order", () => {
    const ae = jersey({ clubId: "club-ae", clubLabel: "Ærø IF" });
    const z = jersey({ clubId: "club-z", clubLabel: "Zulte" });
    const view = build([ae, z], { sort: "club" });
    expect(view.groups.map((group) => group.label)).toEqual(["Zulte", "Ærø IF"]);
  });

  it("season newest first by start year, stable on ties", () => {
    expect(ids(build(all, { sort: "seasonNewest" }))).toEqual([b.id, d.id, a.id, c.id]);
  });

  it("season oldest first by start year, stable on ties", () => {
    expect(ids(build(all, { sort: "seasonOldest" }))).toEqual([c.id, a.id, b.id, d.id]);
  });

  it("puts a label without a start year last in both season sorts", () => {
    const odd = jersey({ seasonLabel: "Retro" });
    const list = [odd, a, c];
    expect(ids(build(list, { sort: "seasonNewest" }))).toEqual([a.id, c.id, odd.id]);
    expect(ids(build(list, { sort: "seasonOldest" }))).toEqual([c.id, a.id, odd.id]);
  });
});

describe("groups", () => {
  const fck = jersey({
    ...FCK,
    seasonLabel: "2023/24",
    size: "l",
    type: "away",
  });
  const fckPlain = jersey({ ...FCK, seasonLabel: "2015/16", size: "xl", type: "home" });
  const dk = jersey({ ...DENMARK, seasonLabel: "1992", size: "m", type: "home" });
  const all = [fck, fckPlain, dk];

  it("has one group without a heading outside club sort", () => {
    for (const sort of ["latest", "seasonNewest", "seasonOldest"] as const) {
      const view = build(all, { sort });
      expect(view.groups).toHaveLength(1);
      expect(view.groups[0]?.label).toBeNull();
      expect(view.groups[0]?.count).toBe(3);
    }
  });

  it("groups by club and national team with a label and count in club sort", () => {
    const view = build(all, { sort: "club" });
    expect(view.groups.map((group) => [group.label, group.count])).toEqual([
      ["Danmark", 1],
      ["F.C. København", 2],
    ]);
  });

  it("has no groups for an empty result", () => {
    expect(build(all, { view: "private" }).groups).toEqual([]);
  });
});

describe("tiles", () => {
  const first = (overrides: Partial<CollectionJersey>) =>
    build([jersey(overrides)]).groups[0]?.tiles[0];

  it("carries club, short season and player with number", () => {
    const tile = first({
      ...FCK,
      seasonLabel: "2011/12",
      playerLabel: "Henry",
      playerNumber: "12",
    });
    expect(tile).toMatchObject({ club: "F.C. København", season: "11/12", detail: "Henry 12" });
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

  it("says how many bids wait, and nothing for open bidding without bids", () => {
    expect(first({ unansweredBidCount: 3 })?.pill).toBe("3 bud");
    expect(first({ biddingEnabled: true, unansweredBidCount: 0 })?.pill).toBeUndefined();
  });

  it("marks a private jersey, also while bids wait", () => {
    expect(first({ private: true })?.isPrivate).toBe(true);
    expect(first({ private: true, unansweredBidCount: 1 })).toMatchObject({
      isPrivate: true,
      pill: "1 bud",
    });
  });

  it("marks a jersey Staff hid with the lock too, since others cannot see it", () => {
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
  it("puts tiles two to a row with no headings outside club sort", () => {
    const list = [jersey(), jersey(), jersey()];
    const rows = toListRows(build(list).groups, 2);
    expect(rows.map((row) => row.kind)).toEqual(["row", "row"]);
    expect(rows[0]?.kind === "row" && rows[0].tiles).toHaveLength(2);
    expect(rows[1]?.kind === "row" && rows[1].tiles).toHaveLength(1);
  });

  it("starts a new row under every heading in club sort", () => {
    const list = [jersey({ ...FCK }), jersey({ ...AGF }), jersey({ ...FCK })];
    const rows = toListRows(build(list, { sort: "club" }).groups, 2);
    expect(rows.map((row) => row.kind)).toEqual(["heading", "row", "heading", "row"]);
    expect(rows[0]).toMatchObject({ kind: "heading", label: "AGF", count: 1 });
    expect(rows[2]).toMatchObject({ kind: "heading", label: "F.C. København", count: 2 });
  });

  it("gives every row a unique key", () => {
    const list = [jersey({ ...FCK }), jersey({ ...AGF }), jersey({ ...FCK }), jersey({ ...AGF })];
    const keys = toListRows(build(list, { sort: "club" }).groups, 2).map((row) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
