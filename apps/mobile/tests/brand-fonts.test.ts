import { describe, expect, it } from "vitest";
import { buildTheme } from "../src/kit-theme/theme";
import { textStyle } from "../src/ui/text-style";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("text when the brand faces failed to load", () => {
  it("drops the face and keeps size, line height and weight", () => {
    const style = textStyle(theme, { variant: "heading", fontsEnabled: false });
    expect(style.fontFamily).toBeUndefined();
    expect(style.fontWeight).toBe("700");
    expect(style.fontSize).toBe(theme.type.heading.fontSize);
    expect(style.lineHeight).toBe(theme.type.heading.lineHeight);
  });

  it("names the loaded face when the fonts are ready", () => {
    const style = textStyle(theme, { variant: "body", fontsEnabled: true });
    expect(style.fontFamily).toBe(theme.type.body.fontFamily);
  });
});
