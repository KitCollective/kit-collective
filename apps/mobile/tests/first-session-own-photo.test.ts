import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type OwnPhotoPickers, pickOwnPhotos } from "../src/first-session/own-photo-source";
import { copy } from "../src/locales";

const srcDir = join(__dirname, "../src/first-session");

function read(file: string) {
  return readFileSync(join(srcDir, file), "utf8");
}

function pickers(overrides: Partial<OwnPhotoPickers> = {}): OwnPhotoPickers {
  return {
    library: async () => ["file:///a.jpg"],
    files: async () => ["file:///f.jpg"],
    ...overrides,
  };
}

describe("own-photo source picking", () => {
  it("asks the photo library for at most three photos and keeps picker order", async () => {
    let asked: number | null = null;
    const uris = await pickOwnPhotos(
      "library",
      pickers({
        library: async ({ selectionLimit }) => {
          asked = selectionLimit;
          return ["a", "b", "c", "d"];
        },
      }),
    );

    expect(asked).toBe(3);
    expect(uris).toEqual(["a", "b", "c"]);
  });

  it("Filer is capped at three too", async () => {
    const uris = await pickOwnPhotos("files", pickers({ files: async () => ["1", "2", "3", "4"] }));

    expect(uris).toEqual(["1", "2", "3"]);
  });

  it("a cancelled or empty pick starts nothing", async () => {
    expect(await pickOwnPhotos("library", pickers({ library: async () => null }))).toBeNull();
    expect(await pickOwnPhotos("files", pickers({ files: async () => [] }))).toBeNull();
  });
});

describe("own-photo road chrome", () => {
  it("the source sheet offers Tag billede, Fotobibliotek and Filer with testIDs", () => {
    const sheet = read("source-sheet.tsx");
    const { options, cancel } = copy.firstSession.source;

    expect(options.camera.title).toBe("Tag billede");
    expect(options.library.title).toBe("Fotobibliotek");
    expect(options.files.title).toBe("Filer");
    expect(cancel).toBe("Annuller");
    expect(sheet).toContain("copy.firstSession.source.options[option.source]");
    expect(sheet).toContain("source-sheet-");
    expect(sheet).toContain("hideChrome");
    expect(sheet).toContain("copy.firstSession.source.cancel");
    expect(sheet).toContain('name="chevron-forward"');
  });

  it("the chooser is the source sheet over welcome, not a plain screen with Upload filer", () => {
    const flow = read("chooser-screen.tsx");
    const host = readFileSync(join(__dirname, "../app/(first-session)/index.tsx"), "utf8");

    expect(flow).toContain("FirstSessionSourceSheet");
    expect(flow).toContain("pickOwnPhotos");
    expect(flow).toContain("capFirstSessionPhotos");
    expect(flow).not.toContain("Upload filer");
    expect(flow).not.toContain("ScreenHeader");
    // iOS presents the system picker only after the sheet's Modal has left.
    expect(flow).toContain("onModalHide");
    expect(host).toContain("FirstSessionChooserScreen");
  });

  it("the analysing screen runs real Vision on the shared analysis view, with no seconds", () => {
    const analysing = read("analysing-screen.tsx");
    const view = read("analysis-view.tsx");

    expect(analysing).toContain("AnalysisView");
    expect(analysing).toContain('testID="analysing-stage"');
    expect(analysing).toContain("classifyVisionJob");
    expect(analysing).toContain("fetchUnsignedVisionJob");
    expect(analysing).toContain("visionResolvedRows");
    expect(view).toContain("copy.firstSession.demo.rows[row]");
    expect(view).not.toContain("demoSecondsLabel");
    expect(view).not.toContain("StyleSheet");
  });

  it("the failure screen keeps the photo and offers both ways out", () => {
    const screen = read("vision-failed-screen.tsx");
    const host = readFileSync(join(__dirname, "../app/(first-session)/index.tsx"), "utf8");

    expect(screen).toContain('testID="vision-failed-stage"');
    expect(screen).toContain('actionTestIdPrefix="vision-failed"');
    expect(screen).toContain("loadPersistedCaptureSession");
    expect(host).toContain("VisionFailedScreen");
    expect(host).toContain('type: "tryAnotherPhoto"');
  });
});
