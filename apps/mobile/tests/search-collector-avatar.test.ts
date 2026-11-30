import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { searchRowStyle } from "@/search/search-row-style";

function read(relative: string) {
  return readFileSync(join(__dirname, relative), "utf8");
}

// Vitest has no React Native renderer, so the call sites are pinned from their source.
describe("a collector in a 44px leading slot uses the sm Avatar", () => {
  it("the Søg typeahead collector hit renders sm and the slot stays 44", () => {
    const row = read("../src/search/typeahead-hit-row.tsx");
    const avatarCase = row.slice(row.indexOf('case "avatar"'), row.indexOf('case "initials"'));

    expect(avatarCase).toContain('size="sm"');
    expect(avatarCase).not.toContain('size="md"');
    expect(searchRowStyle(buildTheme({ scheme: "light", reduceMotion: false })).leading.width).toBe(
      44,
    );
    expect(row).not.toContain("overhang");
  });

  it("the Samlere shelf rows on Søg home are the same row", () => {
    const home = read("../app/(tabs)/search/index.tsx");
    const shelf = home.slice(home.indexOf('testID="magazine-shelf-collectors"'));

    expect(shelf).toContain("<TypeaheadHitRow");
    expect(shelf).toContain('kind: "avatar"');
    expect(home).not.toContain("<Avatar");
  });
});
