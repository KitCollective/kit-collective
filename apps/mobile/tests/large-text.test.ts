import { describe, expect, it } from "vitest";
import { sourceSheetStyle } from "@/capture/capture-style";
import type { CollectionGroup } from "@/collection/collection-view-model";
import { toListRows } from "@/collection/collection-view-model";
import { buildTheme } from "@/kit-theme/theme";
import { gridColumns, inRows, isLargeText } from "@/ui/large-text";
import { questionPanelStyle } from "@/ui/question-panel-style";
import { sheetMaxHeight } from "@/ui/sheet-style";
import { BIG_ROLE_MAX_SCALE, linesFor, maxScaleOf } from "@/ui/text-style";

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
    // SAFETY: toListRows only counts tiles and reads no field except id, so a bare id stands in for a full tile.
    const tile = (id: string) => ({ id }) as never;
    const groups: CollectionGroup[] = [
      { key: "all", label: null, count: 3, tiles: [tile("a"), tile("b"), tile("c")] },
    ];
    expect(toListRows(groups, 2).map((row) => row.kind === "row" && row.tiles.length)).toEqual([
      2, 1,
    ]);
    expect(toListRows(groups, 1).map((row) => row.kind === "row" && row.tiles.length)).toEqual([
      1, 1, 1,
    ]);
  });
});

describe("Large text: roles", () => {
  it("caps the big roles at about 1.3 and lets the rest scale in full", () => {
    expect(maxScaleOf("title")).toBe(BIG_ROLE_MAX_SCALE);
    expect(maxScaleOf("screenTitle")).toBe(BIG_ROLE_MAX_SCALE);
    expect(maxScaleOf("seasonMd")).toBe(BIG_ROLE_MAX_SCALE);
    for (const variant of ["heading", "headingSm", "body", "label", "caption"] as const) {
      expect(maxScaleOf(variant)).toBeUndefined();
    }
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
});

describe("Large text: two pieces side by side stack instead", () => {
  const theme = buildTheme({ scheme: "light", reduceMotion: false });

  it("puts a question panel's button under the question, so the question keeps whole words", () => {
    const ordinary = questionPanelStyle(theme, {
      bottomInset: 34,
      largeText: false,
    });
    const large = questionPanelStyle(theme, {
      bottomInset: 34,
      largeText: true,
    });

    expect(ordinary.heading).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
    });
    expect(large.heading).toMatchObject({
      flexDirection: "column",
      alignItems: "flex-start",
    });
  });

  it("stacks the add sheet's two source tiles, so a title keeps whole words", () => {
    expect(sourceSheetStyle(theme, { largeText: false }).tiles).toMatchObject({
      flexDirection: "row",
    });
    expect(sourceSheetStyle(theme, { largeText: true }).tiles).toMatchObject({
      flexDirection: "column",
    });
  });
});
