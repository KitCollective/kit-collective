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
    expect(header).toContain('title="Samling"');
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
