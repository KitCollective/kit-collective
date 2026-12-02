import { describe, expect, it } from "vitest";
import type { CollectionGroup } from "@/collection/collection-view-model";
import { toListRows } from "@/collection/collection-view-model";
import { threadRowStyle } from "@/inbox/thread-row-style";
import { buildTheme } from "@/kit-theme/theme";
import { pageIdentityStyle } from "@/search/page-identity-style";
import { searchSectionStyle } from "@/search/search-section-style";
import { teamRowStyle } from "@/search/team-row-style";
import { gridColumns, inRows, isLargeText } from "@/ui/large-text";
import { sheetMaxHeight, sheetStyle } from "@/ui/sheet-style";
import { BIG_ROLE_MAX_SCALE, linesFor, maxScaleOf, type TextVariant } from "@/ui/text-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });

/** iOS font scales: medium, the largest ordinary size, AX1, AX3. */
const MEDIUM = 1;
const LARGEST_ORDINARY = 1.353;
const AX1 = 1.64;
const AX3 = 2.35;

describe("Large text: which sizes count", () => {
  it("treats the ordinary sizes as ordinary and AX1 upward as large", () => {
    expect(isLargeText(MEDIUM)).toBe(false);
    expect(isLargeText(LARGEST_ORDINARY)).toBe(false);
    expect(isLargeText(AX1)).toBe(true);
    expect(isLargeText(AX3)).toBe(true);
  });

  it("holds two columns of tiles up to the largest ordinary size and one column from AX1", () => {
    expect(gridColumns(MEDIUM)).toBe(2);
    expect(gridColumns(LARGEST_ORDINARY)).toBe(2);
    expect(gridColumns(AX1)).toBe(1);
    expect(gridColumns(AX3)).toBe(1);
  });

  it("cuts a list into rows of the given width, the last row short", () => {
    expect(inRows(["a", "b", "c"], 2)).toEqual([["a", "b"], ["c"]]);
    expect(inRows(["a", "b", "c"], 1)).toEqual([["a"], ["b"], ["c"]]);
    expect(inRows([], 2)).toEqual([]);
  });

  it("starts the Samling rows one tile wide with large text", () => {
    const tile = (id: string) => ({ id }) as never;
    const groups: CollectionGroup[] = [
      { key: "all", label: null, count: 3, tiles: [tile("a"), tile("b"), tile("c")] },
    ];
    expect(toListRows(groups).map((row) => row.kind === "row" && row.tiles.length)).toEqual([2, 1]);
    expect(toListRows(groups, 1).map((row) => row.kind === "row" && row.tiles.length)).toEqual([
      1, 1, 1,
    ]);
  });
});

describe("Large text: roles", () => {
  it("caps the big roles at about 1.3 and lets the rest scale in full", () => {
    const capped: TextVariant[] = [
      "screenTitle",
      "heroTitle",
      "numberXl",
      "season",
      "seasonMd",
      "title",
    ];
    const full: TextVariant[] = ["heading", "headingSm", "body", "label", "caption", "seasonSm"];

    for (const variant of capped) {
      expect(maxScaleOf(variant)).toBe(BIG_ROLE_MAX_SCALE);
    }
    for (const variant of full) {
      expect(maxScaleOf(variant)).toBeUndefined();
    }
    expect(BIG_ROLE_MAX_SCALE).toBeGreaterThan(1.2);
    expect(BIG_ROLE_MAX_SCALE).toBeLessThan(1.4);
  });

  it("changes no line count at the usual sizes", () => {
    expect(linesFor("label", 1, false)).toBe(1);
    expect(linesFor("caption", 1, false)).toBe(1);
    expect(linesFor("heading", undefined, false)).toBeUndefined();
  });

  it("lets a title, heading or label wrap without a cut when the text is large", () => {
    for (const variant of ["title", "heading", "headingSm", "label"] as const) {
      expect(linesFor(variant, 1, true)).toBeUndefined();
    }
  });

  it("gives secondary text at least two lines, and keeps a larger limit", () => {
    expect(linesFor("caption", 1, true)).toBe(2);
    expect(linesFor("body", 1, true)).toBe(2);
    expect(linesFor("caption", 3, true)).toBe(3);
  });

  it("leaves a big role on the line count its screen chose", () => {
    expect(linesFor("seasonMd", 1, true)).toBe(1);
  });
});

describe("Large text: sheets", () => {
  const insets = { top: 59, bottom: 34 };

  it("stays at four fifths of the screen at the usual sizes", () => {
    expect(sheetMaxHeight({ windowHeight: 874, insets, largeText: false })).toBeCloseTo(699.2);
  });

  it("takes the screen less the safe areas when the text is large", () => {
    expect(sheetMaxHeight({ windowHeight: 874, insets, largeText: true })).toBe(874 - 59 - 34);
  });

  it("puts the maximum height on the panel and gives the dock a gap of its own", () => {
    const style = sheetStyle(light, { variant: "confirm", maxHeight: 500 });
    expect(style.panel).toMatchObject({ maxHeight: 500 });
    expect(style.dock.gap).toBe(light.space.md);
  });
});

describe("Large text: rows", () => {
  it("puts the time and the amount of an Indbakke row under the name, not beside it", () => {
    const usual = threadRowStyle(light, { unread: false, selected: false });
    const large = threadRowStyle(light, { unread: false, selected: false, largeText: true });

    expect(usual.topLine).toMatchObject({ flexDirection: "row" });
    expect(large.topLine).not.toHaveProperty("flexDirection");
    expect(large.amount.alignSelf).toBe("flex-start");
    expect(usual.amount).not.toHaveProperty("alignSelf");
  });

  it("keeps a row at least as tall as its token, never a fixed height", () => {
    const row = threadRowStyle(light, { unread: false, selected: false, largeText: true }).row;
    expect(row.minHeight).toBe(light.size.rowTall);
    expect(row).not.toHaveProperty("height");
  });

  it("stacks mark, name and season of a Søg page, and keeps the row at the usual sizes", () => {
    expect(pageIdentityStyle(light).row.flexDirection).toBe("row");
    expect(pageIdentityStyle(light, { largeText: true }).row.flexDirection).toBe("column");
  });

  it("turns the Søg teams into a list with the name beside the crest", () => {
    expect(teamRowStyle(light).team).toMatchObject({ alignItems: "center", maxWidth: 100 });
    expect(teamRowStyle(light, { largeText: true }).team).toMatchObject({ flexDirection: "row" });
  });

  it("wraps a Søg section's action under its title instead of cutting the title", () => {
    const style = searchSectionStyle(light);
    expect(style.heading.flexWrap).toBe("wrap");
    expect(style.title.flexShrink).toBe(1);
  });
});
