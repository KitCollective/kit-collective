import { describe, expect, it } from "vitest";
import { buildTheme } from "../src/kit-theme/theme";
import { sendBidStyle } from "../src/search/send-bid-style";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("Send bud summary row (Large text, rules 4 and 5)", () => {
  it("keeps photo, name and season in one row at usual sizes", () => {
    const usual = sendBidStyle(theme);

    expect(usual.summary.flexDirection).toBe("row");
    expect(usual.text).toMatchObject({ flex: 1 });
  });

  it("stacks the photo above a full-width name at large text, so a long club name keeps its words whole", () => {
    const large = sendBidStyle(theme, { largeText: true });

    expect(large.summary.flexDirection).toBe("column");
    expect(large.text).toMatchObject({ alignSelf: "stretch" });
  });
});
