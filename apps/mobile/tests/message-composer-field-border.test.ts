import { describe, expect, it } from "vitest";
import { composerFieldBorder, messageComposerStyle } from "@/inbox/message-composer-style";
import { buildTheme } from "@/kit-theme/theme";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("composerFieldBorder", () => {
  it("uses border.subtle at rest", () => {
    expect(composerFieldBorder(theme, false)).toEqual({
      borderColor: theme.color.borderSubtle,
      borderWidth: 1,
    });
  });

  it("uses border.strong / border.focus on focus", () => {
    expect(composerFieldBorder(theme, true)).toEqual({
      borderColor: theme.color.contentPrimary,
      borderWidth: 2,
    });
  });
});

describe("composer field at large text", () => {
  const input = (fontScale: number) =>
    messageComposerStyle(theme, { focused: false, canSend: false, fontScale }).input;

  it("raises its ceiling with the text size, so the placeholder wraps whole at AX3 (Large text 2)", () => {
    expect(input(3.1).maxHeight).toBeCloseTo(input(1).maxHeight * 3.1);
  });

  it("never drops below the usual ceiling at small sizes", () => {
    expect(input(0.8).maxHeight).toBe(input(1).maxHeight);
  });
});
