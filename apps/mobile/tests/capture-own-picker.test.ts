import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  exportPickedPhotos,
  loadOpening,
  pickButtonLabel,
  pickedAfterLeavingToday,
  pickWithBestGalleryPicker,
  toggleAllPicked,
  togglePicked,
} from "../src/capture/ownPicker";
import type { PhotoLibrary, PhotoQuery } from "../src/capture/photoLibraryTypes";

const NOW = new Date(2026, 10, 30, 14, 0).getTime();
const TODAY_START = new Date(2026, 10, 30, 0, 0).getTime();

function library(overrides: Partial<PhotoLibrary> = {}, todayIds: string[] = []): PhotoLibrary {
  return {
    requestFullAccess: async () => true,
    photos: async (query: PhotoQuery) =>
      query.since === undefined ? [{ id: "ph://old" }] : todayIds.map((id) => ({ id })),
    albums: async () => [],
    fileUri: async (id) => `file:///library/${id.slice(5)}.heic`,
    ...overrides,
  };
}

describe("which gallery picker opens", () => {
  const run = (photoLibrary: PhotoLibrary | null) =>
    pickWithBestGalleryPicker({
      library: photoLibrary,
      own: async () => ["own"],
      system: async () => ["system"],
    });

  it("opens the app's own picker with full photo access", async () => {
    expect(await run(library())).toEqual(["own"]);
  });

  it("opens the system picker when the Collector says no or allows only some photos", async () => {
    expect(await run(library({ requestFullAccess: async () => false }))).toEqual(["system"]);
  });

  it("opens the system picker where there is no library to read (Android, web)", async () => {
    expect(await run(null)).toEqual(["system"]);
  });

  it("opens the system picker when asking for access fails", async () => {
    const broken = library({
      requestFullAccess: async () => {
        throw new Error("no native module");
      },
    });

    expect(await run(broken)).toEqual(["system"]);
  });
});

describe("what is chosen when the picker opens", () => {
  it("preselects every photo taken today, in the order they were taken", async () => {
    const queries: PhotoQuery[] = [];
    const opening = await loadOpening(
      library({
        photos: async (query) => {
          queries.push(query);
          return [{ id: "ph://a" }, { id: "ph://b" }];
        },
      }),
      NOW,
    );

    expect(queries).toEqual([{ since: TODAY_START, oldestFirst: true }]);
    expect(opening.picked).toEqual(["ph://a", "ph://b"]);
    expect(opening.tab).toBe("today");
  });

  it("opens on the recent photos, with nothing chosen, when none are from today", async () => {
    const opening = await loadOpening(library(), NOW);

    expect(opening.picked).toEqual([]);
    expect(opening.tab).toBe("recent");
  });
});

describe("leaving Today without touching its preselection", () => {
  it("drops the photos that were only chosen for the Collector", () => {
    expect(pickedAfterLeavingToday(["a", "b"], { touched: false })).toEqual([]);
  });

  it("keeps them once the Collector has chosen or unchosen a photo", () => {
    expect(pickedAfterLeavingToday(["a"], { touched: true })).toEqual(["a"]);
  });
});

describe("choosing every photo shown", () => {
  it("adds the ones not chosen yet, after what is chosen, in the order shown", () => {
    expect(toggleAllPicked(["x", "b"], ["a", "b", "c"])).toEqual(["x", "b", "a", "c"]);
  });

  it("takes them all out when every one is chosen, and leaves other picks alone", () => {
    expect(toggleAllPicked(["x", "a", "b"], ["a", "b"])).toEqual(["x"]);
  });
});

describe("choosing photos", () => {
  it("adds a tapped photo last and takes a chosen one out", () => {
    expect(togglePicked(["a", "b"], "c")).toEqual(["a", "b", "c"]);
    expect(togglePicked(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });

  it("names the action after what will happen to the count", () => {
    expect(pickButtonLabel(0)).toBe("Vælg fotos");
    expect(pickButtonLabel(1)).toBe("Brug 1 foto");
    expect(pickButtonLabel(3)).toBe("Brug 3 fotos");
    expect(pickButtonLabel(4)).toBe("Sortér 4 fotos");
    expect(pickButtonLabel(21)).toBe("Sortér 21 fotos");
  });
});

describe("handing the chosen photos on", () => {
  const ids = ["ph://a", "ph://b", "ph://c", "ph://d", "ph://e"];

  it("copies every photo to an app file, in the chosen order", async () => {
    const result = await exportPickedPhotos(ids, {
      fileUri: library().fileUri,
      toJpeg: async (uri) => `${uri}.jpg`,
    });

    expect(result.failed).toEqual([]);
    expect(result.uris).toEqual(
      ["a", "b", "c", "d", "e"].map((name) => `file:///library/${name}.heic.jpg`),
    );
  });

  it("names the photos it could not fetch instead of dropping them silently", async () => {
    const result = await exportPickedPhotos(ids, {
      fileUri: async (id) => {
        if (id === "ph://c") {
          throw new Error("only in iCloud");
        }
        return id;
      },
      toJpeg: async (uri) => uri,
    });

    expect(result.failed).toEqual(["ph://c"]);
    expect(result.uris).toEqual(["ph://a", "ph://b", "ph://d", "ph://e"]);
  });
});

describe("photo access in the native build", () => {
  const read = (path: string) => JSON.parse(readFileSync(join(__dirname, path), "utf8"));

  it("says in Danish why iOS is asked for the photos, without the extra limited-access alert", () => {
    const { infoPlist } = read("../app.json").expo.ios;

    expect(infoPlist.NSPhotoLibraryUsageDescription).toBe(
      "KitCollective viser dine fotos, så du kan vælge flere billeder af dine trøjer på én gang.",
    );
    expect(infoPlist.PHPhotoLibraryPreventAutomaticLimitedAccessAlert).toBe(true);
  });

  it("keeps the media library module, and its permissions, out of Android", () => {
    const manifest = read("../package.json");

    expect(manifest.expo.autolinking.android.exclude).toContain("expo-media-library");
  });
});
