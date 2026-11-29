import { describe, expect, it } from "vitest";
import { threadRowStyle } from "@/inbox/thread-row-style";
import { formatThreadTime } from "@/inbox/thread-time";
import { buildTheme } from "@/kit-theme/theme";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const both = [
  ["light", light],
  ["dark", dark],
] as const;

describe("ThreadRow", () => {
  it.each(both)("underlines a Bud's amount with the attention colour (%s)", (_name, theme) => {
    const { amount } = threadRowStyle(theme, { unread: false, selected: false });

    expect(amount).toEqual({
      borderBottomWidth: theme.size.rail,
      borderBottomColor: theme.color.attention,
    });
  });

  it.each(both)("signals unread with an 8pt dot, never a row fill (%s)", (_name, theme) => {
    const unread = threadRowStyle(theme, { unread: true, selected: false });
    const read = threadRowStyle(theme, { unread: false, selected: false });

    expect(unread.dot).toMatchObject({
      width: 8,
      height: 8,
      backgroundColor: theme.color.fillPrimary,
    });
    expect(unread.row).toEqual(read.row);
    expect(unread.snippetColor).toBe("contentPrimary");
    expect(read.snippetColor).toBe("contentSecondary");
  });

  it("marks the selected row of the wide layout with a fill and a leading edge", () => {
    const { row } = threadRowStyle(light, { unread: false, selected: true });

    expect(row).toMatchObject({
      backgroundColor: light.color.fillSecondary,
      borderLeftColor: light.color.fillPrimary,
    });
  });

  it("is a hairline row that may grow with the text", () => {
    const { row, body } = threadRowStyle(light, { unread: false, selected: false });

    expect(row.minHeight).toBeGreaterThanOrEqual(light.size.hitTarget);
    expect(row).not.toHaveProperty("height");
    expect(body.borderBottomColor).toBe(light.color.borderSubtle);
  });

  it("keeps the relative time of a row", () => {
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

    expect(formatThreadTime(minutesAgo(0))).toBe("1 min");
    expect(formatThreadTime(minutesAgo(130))).toBe("2 t");
    expect(formatThreadTime(minutesAgo(60 * 49))).toBe("2 d");
  });
});
