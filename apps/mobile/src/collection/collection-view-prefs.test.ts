import { describe, expect, it } from "vitest";
import { NO_COLLECTION_FILTERS } from "@/collection/collection-filter";
import {
  COLLECTION_VIEW_PREFS_DEFAULT,
  type CollectionViewPrefs,
  collectionViewPrefsKey,
  readCollectionViewPrefs,
  storeCollectionViewPrefs,
} from "@/collection/collection-view-prefs";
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

const DEFAULT: CollectionViewPrefs = {
  sort: "newest",
  filters: { decades: [], types: [], showOnly: [] },
  layout: "grid",
};

async function readRaw(stored: unknown): Promise<CollectionViewPrefs> {
  const store = mapStore();
  store.map.set(collectionViewPrefsKey("user-1"), JSON.stringify(stored));
  return readCollectionViewPrefs(store, "user-1");
}

describe("collection view prefs", () => {
  it("keys the choice by account", () => {
    expect(collectionViewPrefsKey("user-1").endsWith("user-1")).toBe(true);
    expect(collectionViewPrefsKey("user-1")).not.toBe(collectionViewPrefsKey("user-2"));
  });

  it("reads Nyeste, no filter and the grid when nothing is stored", async () => {
    expect(await readCollectionViewPrefs(mapStore(), "user-1")).toEqual(DEFAULT);
    expect(COLLECTION_VIEW_PREFS_DEFAULT).toEqual(DEFAULT);
    expect(COLLECTION_VIEW_PREFS_DEFAULT.filters).toEqual(NO_COLLECTION_FILTERS);
  });

  it("restores sort, filters and layout stored for the same account", async () => {
    const store = mapStore();
    const prefs: CollectionViewPrefs = {
      sort: "sideAZ",
      filters: { decades: [1990, 2000], types: ["away"], showOnly: ["signed"] },
      layout: "rail",
    };
    expect(await storeCollectionViewPrefs(store, "user-1", prefs)).toBe(true);
    expect(await readCollectionViewPrefs(store, "user-1")).toEqual(prefs);
  });

  it("keeps accounts apart on one device", async () => {
    const store = mapStore();
    await storeCollectionViewPrefs(store, "user-1", {
      ...DEFAULT,
      sort: "oldestSeason",
      filters: { ...NO_COLLECTION_FILTERS, types: ["gk"] },
    });
    expect(await readCollectionViewPrefs(store, "user-2")).toEqual(DEFAULT);
  });

  it("stores no old view field", async () => {
    const store = mapStore();
    await storeCollectionViewPrefs(store, "user-1", DEFAULT);
    const stored: unknown = JSON.parse(store.map.get(collectionViewPrefsKey("user-1")) ?? "{}");
    expect(stored).toEqual({
      sort: "newest",
      filters: { decades: [], types: [], showOnly: [] },
      layout: "grid",
    });
  });

  it("falls back to the default on a broken or unknown value", async () => {
    const store = mapStore();
    store.map.set(collectionViewPrefsKey("user-1"), "not json");
    expect(await readCollectionViewPrefs(store, "user-1")).toEqual(DEFAULT);
    expect(await readRaw(null)).toEqual(DEFAULT);
    expect(await readRaw({ sort: 4, filters: "nope", layout: "shelf" })).toEqual(DEFAULT);
  });

  it("keeps the valid filter values and drops unknown or repeated ones", async () => {
    expect(
      await readRaw({
        filters: {
          decades: [2020, 1980, "1990", 1990, 2020],
          types: ["fourth", "home", "home"],
          showOnly: ["private", "missingData"],
        },
      }),
    ).toEqual({
      ...DEFAULT,
      filters: { decades: [1990, 2020], types: ["home"], showOnly: ["missingData"] },
    });
    expect(await readRaw({ filters: { decades: "1990" } })).toEqual(DEFAULT);
  });

  it("reads the default when storage throws and reports a failed store", async () => {
    const broken: PromptStore = {
      get: async () => {
        throw new Error("denied");
      },
      set: async () => {
        throw new Error("denied");
      },
    };
    expect(await readCollectionViewPrefs(broken, "user-1")).toEqual(DEFAULT);
    expect(await storeCollectionViewPrefs(broken, "user-1", DEFAULT)).toBe(false);
  });
});

describe("migration from the views before Samling 2.1", () => {
  it("turns the old Åbne for bud view into the Åben for bud filter", async () => {
    expect(await readRaw({ view: "open", sort: "latest", layout: "rail" })).toEqual({
      sort: "newest",
      filters: { ...NO_COLLECTION_FILTERS, showOnly: ["openForBids"] },
      layout: "rail",
    });
  });

  it("drops the views that went (Med bud, Private) and Alle to no filter", async () => {
    for (const view of ["all", "bids", "private"]) {
      expect((await readRaw({ view, sort: "latest", layout: "grid" })).filters).toEqual(
        NO_COLLECTION_FILTERS,
      );
    }
  });

  it("maps the old sorts to the new ones", async () => {
    expect((await readRaw({ view: "all", sort: "latest" })).sort).toBe("newest");
    expect((await readRaw({ view: "all", sort: "club" })).sort).toBe("sideAZ");
    expect((await readRaw({ view: "all", sort: "seasonOldest" })).sort).toBe("oldestSeason");
    // No newest-season sort any more: it reads as Nyeste.
    expect((await readRaw({ view: "all", sort: "seasonNewest" })).sort).toBe("newest");
  });

  it("lets stored new filters win over an old view in the same entry", async () => {
    expect(
      (
        await readRaw({
          view: "open",
          filters: { decades: [], types: ["away"], showOnly: [] },
        })
      ).filters,
    ).toEqual({ ...NO_COLLECTION_FILTERS, types: ["away"] });
  });
});
