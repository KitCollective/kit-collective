import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");
const screen = () => read("app/(tabs)/collection/index.tsx");

describe("Samling on the Trøjerummet system", () => {
  it("has no style sheet of its own", () => {
    expect(screen()).not.toContain("StyleSheet");
    expect(screen()).not.toMatch(/style=/);
    expect(screen()).not.toContain("@/theme/tokens");
  });

  it("puts the count and the capture action in the new header", () => {
    const header = read("src/components/collection-header.tsx");
    expect(header).toContain("<ScreenHeader");
    expect(header).toContain("title={copy.collection.header.title}");
    expect(read("src/locales/da/collection.ts")).toContain('title: "Samling"');
    expect(header).toContain("count={count}");
    expect(header).toContain('testID: "collection-add"');
    expect(screen()).toContain("count={totalJerseyCount}");
  });

  it("starts capture straight from the empty rail, by camera or from photos", () => {
    expect(screen()).toContain('startCaptureFrom("camera")');
    expect(screen()).toContain('startCaptureFrom("gallery")');
  });

  it("shows tile skeletons while loading, not a spinner", () => {
    expect(screen()).not.toContain("ActivityIndicator");
    expect(read("src/collection/collection-loading.tsx")).toContain('<Skeleton shape="tile"');
  });

  it("sends the access token with the crest mark", () => {
    expect(read("src/collection/collection-grid.tsx")).toContain("crestHeaders={headers}");
  });

  it("tints the native tab bar from the Trøjerummet theme", () => {
    const layout = read("app/(tabs)/_layout.tsx");
    expect(layout).toContain('buildTheme({ scheme: "light"');
    expect(layout).toContain('buildTheme({ scheme: "dark"');
    expect(layout).toContain("NativeTabs");
  });
});

describe("Samling's rail", () => {
  it("switches between grid and rail from the header, and remembers the choice", () => {
    expect(read("src/components/collection-header.tsx")).toContain("<SegmentedControl");
    expect(screen()).toContain("onLayoutChange={selectLayout}");
    expect(screen()).toContain('prefs.layout === "rail"');
  });

  it("shows the rail instead of the crest filter and the grid", () => {
    expect(screen()).toContain("<JerseyRail");
    expect(read("src/collection/jersey-rail.tsx")).toContain("<TextTabs");
  });
});

describe("Samling's draft and offline states", () => {
  it("resumes a parked capture in every state that has a header", () => {
    expect(screen().match(/<DraftResumeRow \/>/g)).toHaveLength(3);
  });

  it("says when there is no connection and keeps the jerseys on screen", () => {
    expect(screen()).toContain('variant="offline"');
    expect(screen()).toContain("setOffline(isUnreachable(error))");
    expect(screen()).toContain("retryWhileOffline(");
  });

  it("tells an unanswered request apart by the name the API client gives its errors", () => {
    expect(read("src/api/collection.ts")).toContain('this.name = "CollectionFetchError"');
  });

  it("loads with the crest bar's shape above the tiles", () => {
    expect(read("src/collection/collection-loading.tsx")).toContain("<CrestSkeletonRow");
  });
});

describe("Samling's crest filter", () => {
  it("replaces the shortcut chips and the facts block", () => {
    expect(screen()).toContain("<CrestFilterBar");
    expect(screen()).not.toContain("CollectionFactsBlock");
  });

  it("leaves no way to create, edit or apply a shortcut", () => {
    for (const trace of [
      "ShortcutsSheet",
      "ShortcutChipRow",
      "genveje-sheet",
      "selectedShortcutId",
      "fetchCollectionShortcuts",
    ]) {
      expect(screen()).not.toContain(trace);
    }
  });

  it("offers to clear a filter that finds nothing", () => {
    expect(screen()).toContain("<FilteredEmpty");
    expect(screen()).toContain("onClear={showAll}");
  });
});
