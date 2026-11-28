import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { textStyle } from "@/ui/text-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });

const variants = [
  "screenTitle",
  "heroTitle",
  "numberXl",
  "season",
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
        lineHeight: role.lineHeight,
        color: theme.color.contentPrimary,
      });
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
