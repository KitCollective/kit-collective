import { describe, expect, it } from "vitest";
import { crestFilterBarStyle, underlineOffset } from "@/collection/crest-filter-bar-style";
import { buildTheme } from "@/kit-theme/theme";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const reduced = buildTheme({ scheme: "light", reduceMotion: true });

describe("crestFilterBarStyle", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("draws the underline in the text colour at rail thickness (%s)", (_name, theme) => {
    const style = crestFilterBarStyle(theme);
    expect(style.underline.backgroundColor).toBe(theme.color.contentPrimary);
    expect(style.underline.height).toBe(theme.size.rail);
  });

  it("gives every filter a full hit target", () => {
    const style = crestFilterBarStyle(light);
    expect(style.item.minWidth).toBeGreaterThanOrEqual(44);
    expect(style.item.minHeight).toBeGreaterThanOrEqual(44);
  });

  it("slides the underline, and moves it at once with reduce motion", () => {
    expect(crestFilterBarStyle(light).duration).toBe(light.motion.duration.base);
    expect(crestFilterBarStyle(reduced).duration).toBe(0);
  });
});

describe("underlineOffset", () => {
  const layouts = { all: { x: 16, width: 44 }, "club-a": { x: 84, width: 44 } };

  it("centres the underline under the chosen filter", () => {
    expect(underlineOffset(layouts, "all", 24)).toBe(26);
    expect(underlineOffset(layouts, "club-a", 24)).toBe(94);
  });

  it("is absent until the filter is measured", () => {
    expect(underlineOffset(layouts, "club-b", 24)).toBeNull();
  });
});
