import { describe, expect, it } from "vitest";
import { buildTheme, type Scheme } from "../src/kit-theme/theme";

function channels(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => Number.parseInt(value.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(["light", "dark"] as Scheme[])(
  "%s scheme contrast (design-system colour table)",
  (scheme) => {
    const { color } = buildTheme({ scheme, reduceMotion: false });

    it("reads primary text on the canvas at AA", () => {
      expect(contrast(color.contentPrimary, color.canvas)).toBeGreaterThanOrEqual(4.5);
    });

    it("reads secondary text on the canvas at AA", () => {
      expect(contrast(color.contentSecondary, color.canvas)).toBeGreaterThanOrEqual(4.5);
    });

    it("reads danger and success on the canvas at AA", () => {
      expect(contrast(color.danger, color.canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(color.success, color.canvas)).toBeGreaterThanOrEqual(4.5);
    });

    it("puts the inverse text on the primary fill at AA", () => {
      expect(contrast(color.contentInverse, color.fillPrimary)).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps ink readable on the attention fill", () => {
      expect(contrast(color.onAttention, color.attention)).toBeGreaterThanOrEqual(4.5);
    });
  },
);

describe("dark scheme", () => {
  it("is a different surface set from light, with no value left unset", () => {
    const light = buildTheme({ scheme: "light", reduceMotion: false }).color;
    const dark = buildTheme({ scheme: "dark", reduceMotion: false }).color;
    expect(dark.canvas).not.toBe(light.canvas);
    expect(dark.fillPrimary).not.toBe(light.fillPrimary);
    for (const value of Object.values(dark)) {
      expect(value).toMatch(/^(#[0-9A-Fa-f]{6}|rgba\(.+\))$/);
    }
  });
});
