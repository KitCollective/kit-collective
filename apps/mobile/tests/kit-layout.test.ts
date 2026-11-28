import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { dividerStyle, inlineStyle, insetStyle, screenStyle, stackStyle } from "@/ui/layout-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });

describe("layout recipes", () => {
  it("stacks in a column with a token gap", () => {
    expect(stackStyle(light, { gap: "md" })).toEqual({ flexDirection: "column", gap: 12 });
  });

  it("maps alignment names for a stack", () => {
    expect(stackStyle(light, { align: "start", justify: "between" })).toEqual({
      flexDirection: "column",
      alignItems: "flex-start",
      justifyContent: "space-between",
    });
  });

  it("lines up in a row, centred unless told otherwise", () => {
    expect(inlineStyle(light, { gap: "sm", wrap: true })).toEqual({
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexWrap: "wrap",
    });
    expect(inlineStyle(light, { align: "baseline" })).toMatchObject({ alignItems: "baseline" });
  });

  it("insets by token on all sides, or per axis", () => {
    expect(insetStyle(light, { all: "lg" })).toEqual({ padding: 16 });
    expect(insetStyle(light, { x: "lg", y: "xs" })).toEqual({
      paddingHorizontal: 16,
      paddingVertical: 4,
    });
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ])("paints the screen and the hairline from the %s theme", (_name, theme) => {
    expect(screenStyle(theme, { topInset: 59 })).toEqual({
      flex: 1,
      backgroundColor: theme.color.canvas,
      paddingTop: 59,
    });
    expect(dividerStyle(theme)).toEqual({ backgroundColor: theme.color.borderSubtle });
  });
});
