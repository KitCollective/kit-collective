import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { textStyle } from "@/ui/text-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });

const variants = [
  "screenTitle",
  "screenTitleSm",
  "heroTitle",
  "numberXl",
  "season",
  "seasonMd",
  "seasonSm",
  "title",
  "heading",
  "headingSm",
  "body",
  "label",
  "caption",
] as const;

describe("textStyle", () => {
  it("covers every type role in the theme", () => {
    expect([...variants].sort()).toEqual(Object.keys(light.type).sort());
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ])("takes face, size, line and colour from the %s theme", (_name, theme) => {
    for (const variant of variants) {
      const role = theme.type[variant];
      expect(textStyle(theme, { variant })).toMatchObject({
        fontFamily: role.fontFamily,
        fontSize: role.fontSize,
        color: theme.color.contentPrimary,
      });
    }
  });

  it("takes the same room in the layout as the theme's line height", () => {
    for (const variant of variants) {
      const { lineHeight, marginTop = 0, marginBottom = 0 } = textStyle(light, { variant });
      expect(lineHeight + marginTop + marginBottom).toBe(light.type[variant].lineHeight);
    }
  });

  it("gives the tall print face room above an accented capital", () => {
    // Saira Extra Condensed 800: descender 0.439 em; the ring of Å reaches about 0.95 em.
    for (const variant of [
      "screenTitle",
      "screenTitleSm",
      "heroTitle",
      "numberXl",
      "season",
      "seasonMd",
      "seasonSm",
    ] as const) {
      const { fontSize, lineHeight } = textStyle(light, { variant });
      expect(lineHeight - 0.439 * fontSize).toBeGreaterThanOrEqual(0.95 * fontSize);
    }
  });

  it("centres the print capitals in the theme's line, so they sit level with other text", () => {
    for (const variant of [
      "screenTitle",
      "screenTitleSm",
      "heroTitle",
      "numberXl",
      "season",
      "seasonMd",
      "seasonSm",
    ] as const) {
      const { fontSize, lineHeight, marginTop = 0 } = textStyle(light, { variant });
      // Baseline sits one descender above the bottom of the line; capitals are 0.688 em tall.
      const capMiddle = marginTop + lineHeight - (0.439 + 0.688 / 2) * fontSize;
      expect(Math.abs(capMiddle - light.type[variant].lineHeight / 2)).toBeLessThanOrEqual(0.5);
    }
  });

  it("uses the named colour of the theme in use", () => {
    expect(textStyle(light, { variant: "body", color: "contentSecondary" }).color).toBe(
      light.color.contentSecondary,
    );
    expect(textStyle(dark, { variant: "body", color: "contentSecondary" }).color).toBe(
      dark.color.contentSecondary,
    );
  });

  it("sets print roles in capitals and leaves others as written", () => {
    expect(textStyle(light, { variant: "screenTitle" }).textTransform).toBe("uppercase");
    expect(textStyle(light, { variant: "screenTitleSm" }).textTransform).toBe("uppercase");
    expect(textStyle(light, { variant: "body" }).textTransform).toBeUndefined();
  });

  it("keeps the weight in the system face when the fonts did not load", () => {
    const weights = ["screenTitle", "title", "heading", "headingSm", "label", "body"] as const;
    const resolved = weights.map((variant) => textStyle(light, { variant, fontsEnabled: false }));
    expect(resolved.map((style) => style.fontFamily)).toEqual(weights.map(() => undefined));
    expect(resolved.map((style) => style.fontWeight)).toEqual([
      "800",
      "800",
      "700",
      "600",
      "600",
      "400",
    ]);
  });

  it("never fixes a height, so text can grow with Dynamic Type", () => {
    expect(textStyle(light, { variant: "heroTitle" })).not.toHaveProperty("height");
  });
});
