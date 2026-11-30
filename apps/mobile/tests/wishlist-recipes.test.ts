import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { wishChoiceStyle } from "@/wishlist/wish-choice-style";
import { wishMatchStyle } from "@/wishlist/wish-match-style";
import { wishRowStyle } from "@/wishlist/wish-row-style";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("wish row recipe", () => {
  it("separates rows by a hairline, without a card", () => {
    const style = wishRowStyle(theme);
    expect(style.row.borderTopColor).toBe(theme.color.borderSubtle);
    expect(style.row).not.toHaveProperty("backgroundColor");
    expect(style.row).not.toHaveProperty("borderRadius");
  });

  it("lets the row grow with Dynamic Type", () => {
    expect(wishRowStyle(theme).row.minHeight).toBe(theme.size.rowTall);
    expect(wishRowStyle(theme).row).not.toHaveProperty("height");
  });
});

describe("wish match recipe", () => {
  it("lets the photo run edge to edge", () => {
    const style = wishMatchStyle(theme);
    expect(style.photo).not.toHaveProperty("paddingHorizontal");
    expect(style.info.paddingHorizontal).toBe(theme.space.lg);
  });
});

describe("wish choice recipe", () => {
  it("marks the selected choice with an ink outline, never a dark fill", () => {
    const style = wishChoiceStyle(theme, { selected: true, grow: false });
    expect(style.cell.borderColor).toBe(theme.color.contentPrimary);
    expect(style.cell.backgroundColor).toBe(theme.color.canvas);
  });

  it("keeps the size of a choice when it is selected", () => {
    const off = wishChoiceStyle(theme, { selected: false, grow: false });
    const on = wishChoiceStyle(theme, { selected: true, grow: false });
    expect(off.cell.borderWidth).toBe(on.cell.borderWidth);
    expect(off.cell.backgroundColor).toBe(theme.color.fillSecondary);
    expect(off.cell.minHeight).toBe(theme.size.hitTarget);
  });
});
