import { describe, expect, it } from "vitest";
import { composerFieldBorder } from "@/inbox/message-composer-style";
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
