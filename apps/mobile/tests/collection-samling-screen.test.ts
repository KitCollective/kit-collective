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

  it("keeps only the title and the capture action in the header, the facts on one line", () => {
    const header = read("src/components/collection-header.tsx");
    expect(header).toContain("<ScreenHeader");
    expect(header).toContain("title={copy.collection.header.title}");
    expect(read("src/locales/da/collection.ts")).toContain('title: "Samling"');
    expect(header).not.toContain("count=");
    expect(header).not.toContain("SegmentedControl");
    expect(header).toContain('testID: "collection-add"');
    expect(header).toContain('variant="caption" color="contentSecondary"');
    expect(screen()).toContain("collectionSummary(jerseys)");
    expect(screen()).toContain("summary={summary}");
  });

  it("starts capture from the empty rail with one button that opens the chooser", () => {
    expect(screen()).toContain("onPress: () => void startCapture(),");
    expect(screen()).not.toContain("startCaptureFrom(");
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
    expect(layout).toContain("NativeTabs");
  });
});

describe("Samling's rail", () => {
  it("switches between grid and rail from the tool row, and remembers the choice", () => {
    expect(read("src/collection/collection-tool-row.tsx")).toContain(
      "onPress={() => onLayoutChange(toggle.next)}",
    );
    expect(screen()).toContain("onLayoutChange={selectLayout}");
    expect(screen()).toContain('prefs.layout === "rail"');
  });

  it("shows the rail instead of the side chips and the grid", () => {
    expect(screen()).toContain("<JerseyRail");
    expect(read("src/collection/jersey-rail.tsx")).toContain("<TextTabs");
  });
});

describe("Samling's draft and offline states", () => {
  it("resumes a parked capture in every state that has a header", () => {
    // Error, empty, and the populated screen twice: under the tool row (Stativ) and under the
    // side chips (Gitter), where "N mangler" sits after a hang-up.
    expect(screen().match(/<DraftResumeRow \/>/g)).toHaveLength(4);
  });

  it("says when there is no connection and keeps the jerseys on screen", () => {
    expect(screen()).toContain("<CollectionOfflinePill />");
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

describe("Samling's tool row and side chips", () => {
  it("replace the crest filter bar, the Vis og sortér sheet and the facts block", () => {
    expect(screen()).toContain("<CollectionToolRow");
    expect(screen()).toContain("<SideChips");
    for (const gone of [
      "CrestFilterBar",
      "ViewSortSheet",
      "ActiveViewChip",
      "CollectionFactsBlock",
    ]) {
      expect(screen()).not.toContain(gone);
    }
  });

  it("searches live over the Collector's own jerseys", () => {
    expect(screen()).toContain("onQueryChange={setQuery}");
    expect(screen()).toContain("buildCollectionView({ jerseys, query,");
  });

  it("opens a side's page from its chip, not a filtered grid", () => {
    expect(screen()).toContain("router.push(sidePageHref(sideKey))");
    expect(screen()).not.toContain("sideKey: teamKey");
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

  it("opens Filtrér from the filter button, counting over the grid before its filters", () => {
    const toolRow = read("src/collection/collection-tool-row.tsx");
    expect(screen()).toContain("filterBase={collectionView.beforeFilters}");
    expect(toolRow).toContain('testID="collection-filter"');
    expect(toolRow).toContain("<FilterSheet");
    expect(toolRow).toContain("onFiltersChange(filterSheet.draft);");
  });

  it("offers to clear a filter that finds nothing", () => {
    expect(screen()).toContain("<FilteredEmpty");
    expect(screen()).toContain("onClear={showAll}");
  });
});
