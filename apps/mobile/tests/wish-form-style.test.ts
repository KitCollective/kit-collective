import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { pickerRowStacks, wishFormStyle } from "@/wishlist/wish-form-style";

const theme = buildTheme({ scheme: "light", reduceMotion: false });
const fit = wishFormStyle(theme, { disabled: false }).pickerFit;
// The row on a 390-wide phone, inside the form's side padding.
const rowWidth = 390 - 2 * theme.space.lg;
const stacks = (
  labelWidth: number | null,
  valueWidth: number | null,
  width: number | null = rowWidth,
) => pickerRowStacks({ rowWidth: width, labelWidth, valueWidth, ...fit });

describe("pickerRowStacks", () => {
  it("keeps label and value on one line at the default text size", () => {
    // "Sæson" and "Alle sæsoner" at 17pt: about 50 and 100 wide.
    expect(stacks(50, 100)).toBe(false);
  });

  it("puts the label above the value when the value would make the label wrap", () => {
    // The same words at accessibility-extra-large, about 2.4 times as wide.
    expect(stacks(120, 240)).toBe(true);
  });

  it("stacks a long club name even at the default text size", () => {
    // "Klub eller landshold" beside "Borussia Mönchengladbach".
    expect(stacks(165, 210)).toBe(true);
  });

  it("counts the gaps and the chevron, and rounds a measured width up", () => {
    const room = rowWidth - 2 * fit.gap - fit.chevronWidth;
    expect(stacks(100, room - 100)).toBe(false);
    expect(stacks(100, room - 100 + 0.2)).toBe(true);
  });

  it("stays one line until the row, the label and the value have all been measured", () => {
    expect(stacks(null, 240)).toBe(false);
    expect(stacks(120, null)).toBe(false);
    expect(stacks(120, 240, null)).toBe(false);
  });
});

describe("wishFormStyle picker row", () => {
  it("lays label and value side by side, or the label above the value when stacked", () => {
    expect(wishFormStyle(theme, { disabled: false }).rowContent.flexDirection).toBe("row");
    expect(wishFormStyle(theme, { disabled: false, stacked: true }).rowContent.flexDirection).toBe(
      "column",
    );
  });

  it("grows with its text instead of a fixed height", () => {
    const row = wishFormStyle(theme, { disabled: false, stacked: true }).row;
    expect(row.minHeight).toBe(theme.size.row);
    expect(row).not.toHaveProperty("height");
  });
});
