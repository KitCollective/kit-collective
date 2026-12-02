import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { numberEmblemStyle } from "@/components/number-emblem-style";
import { buildTheme } from "@/kit-theme/theme";

const theme = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });

/** The height a numeral takes in layout: its line plus the margins that trim it. */
function layoutHeight(numeral: { lineHeight: number; marginTop?: number; marginBottom?: number }) {
  return numeral.lineHeight + (numeral.marginTop ?? 0) + (numeral.marginBottom ?? 0);
}

describe("numberEmblemStyle sizes", () => {
  it("md is a hit-target tile on the season-md numeral", () => {
    const style = numberEmblemStyle(theme, "md", "rest");
    expect(style.tile.width).toBe(theme.size.hitTarget);
    expect(style.tile.height).toBe(theme.size.hitTarget);
    expect(style.tile.borderRadius).toBe(theme.radius.md);
    expect(style.numeral?.fontSize).toBe(theme.type.seasonMd.fontSize);
    expect(style.numeral?.fontFamily).toBe(theme.type.seasonMd.fontFamily);
  });

  it("lg is a button-height tile on the season numeral", () => {
    const style = numberEmblemStyle(theme, "lg", "rest");
    expect(style.tile.width).toBe(theme.size.button);
    expect(style.tile.height).toBe(theme.size.button);
    expect(style.numeral?.fontSize).toBe(theme.type.season.fontSize);
  });

  it("never lets the numeral take more room than the tile", () => {
    for (const size of ["md", "lg"] as const) {
      const style = numberEmblemStyle(theme, size, "selected");
      if (!style.numeral) {
        throw new Error("a selected emblem has a numeral");
      }
      expect(layoutHeight(style.numeral)).toBeLessThanOrEqual(style.tile.height);
    }
  });

  it("centres the content", () => {
    const style = numberEmblemStyle(theme, "md", "rest");
    expect(style.tile.alignItems).toBe("center");
    expect(style.tile.justifyContent).toBe("center");
  });

  it("keeps the size when the brand faces are not loaded", () => {
    const style = numberEmblemStyle(theme, "lg", "rest", false);
    expect(style.numeral?.fontFamily).toBeUndefined();
    expect(style.numeral?.fontWeight).toBeDefined();
    expect(style.numeral?.fontSize).toBe(theme.type.season.fontSize);
  });
});

describe("numberEmblemStyle states", () => {
  it("selected is fill.primary with content.inverse", () => {
    const style = numberEmblemStyle(theme, "md", "selected");
    expect(style.tile.backgroundColor).toBe(theme.color.fillPrimary);
    expect(style.numeral?.color).toBe(theme.color.contentInverse);
    expect(style.tile.borderWidth).toBe(0);
  });

  it("rest is fill.secondary with content.primary", () => {
    const style = numberEmblemStyle(theme, "md", "rest");
    expect(style.tile.backgroundColor).toBe(theme.color.fillSecondary);
    expect(style.numeral?.color).toBe(theme.color.contentPrimary);
    expect(style.tile.borderWidth).toBe(0);
  });

  it("add is a dashed border.subtle outline with no fill, no numeral, and a plus icon", () => {
    const style = numberEmblemStyle(theme, "md", "add");
    expect(style.tile.borderStyle).toBe("dashed");
    expect(style.tile.borderColor).toBe(theme.color.borderSubtle);
    expect(style.tile.borderWidth).toBe(1);
    expect(style.tile.backgroundColor).toBeUndefined();
    expect(style.numeral).toBeNull();
    expect(style.icon).not.toBeNull();
  });

  it("selected and rest carry no icon", () => {
    expect(numberEmblemStyle(theme, "md", "selected").icon).toBeNull();
    expect(numberEmblemStyle(theme, "lg", "rest").icon).toBeNull();
  });

  it("follows the dark scheme tokens", () => {
    const style = numberEmblemStyle(dark, "md", "selected");
    expect(style.tile.backgroundColor).toBe(dark.color.fillPrimary);
    expect(style.numeral?.color).toBe(dark.color.contentInverse);
    expect(dark.color.fillPrimary).not.toBe(theme.color.fillPrimary);
  });
});

describe("numberEmblemStyle fixed tile", () => {
  it("does not scale the numeral with Dynamic Type", () => {
    for (const state of ["selected", "rest", "add"] as const) {
      expect(numberEmblemStyle(theme, "md", state).allowFontScaling).toBe(false);
    }
  });
});

describe("NumberEmblem component source", () => {
  const source = readFileSync(join(__dirname, "number-emblem.tsx"), "utf8");

  it("is not an accessibility element itself", () => {
    expect(source).not.toMatch(/accessibilityLabel/);
    expect(source).not.toMatch(/accessibilityRole/);
    expect(source).not.toMatch(/\baccessible=/);
  });

  it("hides the plus icon from assistive tech", () => {
    expect(source).toContain("accessibilityElementsHidden");
    expect(source).toContain('importantForAccessibility="no-hide-descendants"');
  });

  it("renders the number as a Text child with font scaling off", () => {
    expect(source).toContain("allowFontScaling={style.allowFontScaling}");
  });

  it("takes its values from the kit theme, no raw colors", () => {
    expect(source).toContain("useKitTheme()");
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(source).not.toMatch(/rgba?\(/);
  });
});
