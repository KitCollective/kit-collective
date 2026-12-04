import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { buildCollectionView } from "@/collection/collection-view-model";
import {
  newIdsForVisit,
  newSinceHangUpKey,
  recordHangUp,
  visitOnFocus,
} from "@/collection/new-since-hang-up";
import type { PromptStore } from "@/profile-prompt/dismissal";

function mapStore(): PromptStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (key) => map.get(key) ?? null,
    set: async (key, value) => {
      map.set(key, value);
    },
  };
}

const ids = (set: ReadonlySet<string>) => [...set].sort();

describe("new since hang-up", () => {
  it("keys the record by Collector", () => {
    expect(newSinceHangUpKey("user-1")).not.toBe(newSinceHangUpKey("user-2"));
    // SecureStore keys allow only letters, digits, ".", "-" and "_".
    expect(newSinceHangUpKey("user-1")).toMatch(/^[\w.-]+$/);
  });

  it("shows the jerseys of the last hang-up on the next visit", async () => {
    const store = mapStore();
    await recordHangUp(store, "user-1", ["a", "b"], 1_000);
    expect(ids(await newIdsForVisit(store, "user-1", "visit-1"))).toEqual(["a", "b"]);
  });

  it("is per Collector", async () => {
    const store = mapStore();
    await recordHangUp(store, "user-1", ["a"], 1_000);
    expect(ids(await newIdsForVisit(store, "user-2", "visit-1"))).toEqual([]);
  });

  it("keeps the mark for the whole visit it was first seen in", async () => {
    const store = mapStore();
    await recordHangUp(store, "user-1", ["a"], 1_000);
    await newIdsForVisit(store, "user-1", "visit-1");
    expect(ids(await newIdsForVisit(store, "user-1", "visit-1"))).toEqual(["a"]);
  });

  it("drops the mark on the visit after the one it was first seen in", async () => {
    const store = mapStore();
    await recordHangUp(store, "user-1", ["a"], 1_000);
    await newIdsForVisit(store, "user-1", "visit-1");
    expect(ids(await newIdsForVisit(store, "user-1", "visit-2"))).toEqual([]);
    expect(ids(await newIdsForVisit(store, "user-1", "visit-3"))).toEqual([]);
  });

  it("is replaced by the next hang-up, and shown again", async () => {
    const store = mapStore();
    await recordHangUp(store, "user-1", ["a", "b"], 1_000);
    await newIdsForVisit(store, "user-1", "visit-1");
    await recordHangUp(store, "user-1", ["c"], 2_000);
    expect(ids(await newIdsForVisit(store, "user-1", "visit-2"))).toEqual(["c"]);
    expect(ids(await newIdsForVisit(store, "user-1", "visit-2"))).toEqual(["c"]);
    expect(ids(await newIdsForVisit(store, "user-1", "visit-3"))).toEqual([]);
  });

  it("records nothing for a hang-up that saved nothing", async () => {
    const store = mapStore();
    await recordHangUp(store, "user-1", ["a"], 1_000);
    await recordHangUp(store, "user-1", [], 2_000);
    expect(ids(await newIdsForVisit(store, "user-1", "visit-1"))).toEqual([]);
  });

  it("reads an unreadable or foreign value as nothing new", async () => {
    const store = mapStore();
    store.map.set(newSinceHangUpKey("user-1"), "{not json");
    expect(ids(await newIdsForVisit(store, "user-1", "visit-1"))).toEqual([]);
    store.map.set(newSinceHangUpKey("user-1"), JSON.stringify({ jerseyIds: [1, "a"] }));
    expect(ids(await newIdsForVisit(store, "user-1", "visit-1"))).toEqual(["a"]);
  });

  it("survives storage that throws", async () => {
    const broken: PromptStore = {
      get: async () => {
        throw new Error("locked");
      },
      set: async () => {
        throw new Error("locked");
      },
    };
    expect(await recordHangUp(broken, "user-1", ["a"], 1_000)).toBe(false);
    expect(ids(await newIdsForVisit(broken, "user-1", "visit-1"))).toEqual([]);
  });

  it("starts a visit on each focus of Samling, but not on the way back from a sub-page", () => {
    let next = 0;
    const newVisitId = () => `visit-${++next}`;
    const first = visitOnFocus(null, false, newVisitId);
    expect(first).toBe("visit-1");
    expect(visitOnFocus(first, true, newVisitId)).toBe("visit-1");
    expect(visitOnFocus(first, false, newVisitId)).toBe("visit-2");
    expect(visitOnFocus(null, true, newVisitId)).toBe("visit-3");
  });

  it("puts the jerseys just hung up first on Samling, marked Ny", async () => {
    const store = mapStore();
    const jersey = (id: string): CollectionJersey => ({
      id,
      clubId: "fck",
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
      clubLabel: "F.C. København",
      nationalTeamLabel: null,
      seasonLabel: "2010/11",
      squadPlayers: [],
      photos: [],
      biddingEnabled: false,
      private: false,
    });
    const jerseys = [jersey("old-1"), jersey("old-2"), jersey("fresh-1"), jersey("fresh-2")];
    await recordHangUp(store, "user-1", ["fresh-1", "fresh-2"], 1_000);
    const newIds = await newIdsForVisit(store, "user-1", "visit-1");
    const tiles = buildCollectionView({ jerseys, sort: "newest", newIds }).groups.flatMap(
      (group) => group.tiles,
    );
    expect(tiles.map((tile) => [tile.id, tile.status ?? null])).toEqual([
      ["fresh-1", "new"],
      ["fresh-2", "new"],
      ["old-1", null],
      ["old-2", null],
    ]);
    expect(tiles[0]?.pill).toBe("Ny");
  });
});
