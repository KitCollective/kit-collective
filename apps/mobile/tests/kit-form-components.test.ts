import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { amountFieldStyle, amountLabel, sanitizeAmount } from "@/ui/amount-field-style";
import { codeCells, codeFieldStyle, sanitizeCode } from "@/ui/code-field-style";
import { listRowStyle } from "@/ui/list-row-style";
import {
  segmentCellGrow,
  segmentedControlStyle,
  segmentsFitOneRow,
} from "@/ui/segmented-control-style";
import { switchStyle } from "@/ui/switch-style";
import { textFieldStyle } from "@/ui/text-field-style";
import { textTabsStyle, underlineFor, underlineTop } from "@/ui/text-tabs-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const reduced = buildTheme({ scheme: "light", reduceMotion: true });

describe("switchStyle", () => {
  it("fills the track with the primary fill only when on", () => {
    expect(switchStyle(light, { on: true, disabled: false }).track.backgroundColor).toBe(
      light.color.fillPrimary,
    );
    expect(switchStyle(light, { on: false, disabled: false }).track.backgroundColor).toBe(
      light.color.fillTertiary,
    );
  });

  it("moves the thumb to the far end when on, and keeps it inside the track", () => {
    const on = switchStyle(light, { on: true, disabled: false });
    const off = switchStyle(light, { on: false, disabled: false });
    expect(off.thumbOffset).toBe(0);
    expect(on.thumbOffset).toBe(on.track.width - on.thumb.width - on.track.padding * 2);
  });

  it("is a full hit target and dims when disabled", () => {
    const style = switchStyle(light, { on: true, disabled: true });
    expect(style.hit.minHeight).toBe(light.size.hitTarget);
    expect(style.track.opacity).toBeLessThan(1);
  });

  it("does not slide when motion is reduced", () => {
    expect(switchStyle(reduced, { on: true, disabled: false }).duration).toBe(0);
  });
});

describe("segmentedControlStyle", () => {
  it("raises the selected cell and never paints it black", () => {
    const { selected } = segmentedControlStyle(light, { kind: "text" });
    expect(selected.backgroundColor).toBe(light.color.surface);
    expect(selected.shadowOpacity).toBe(light.elevation.selected.shadowOpacity);
    expect(segmentedControlStyle(dark, { kind: "text" }).selected.backgroundColor).toBe(
      dark.color.fillTertiary,
    );
  });

  it("sets numbers in the print face and words in the label face", () => {
    expect(segmentedControlStyle(light, { kind: "number" }).labelVariant).toBe("seasonSm");
    expect(segmentedControlStyle(light, { kind: "text" }).labelVariant).toBe("headingSm");
  });

  it("shares the row equally, or gives a longer label more of it", () => {
    expect(segmentCellGrow(false)).toBeNull();
    expect(segmentCellGrow(true)).toEqual({ flex: 1 });
    expect(segmentCellGrow("byLabel")).toEqual({ flexGrow: 1, flexBasis: "auto" });
  });

  describe("stacking when the labels do not fit one row", () => {
    const fit = segmentedControlStyle(light, { kind: "text" }).fit;
    const room = (labelWidths: (number | null)[], trackWidth: number | null = 358) =>
      segmentsFitOneRow({ trackWidth, labelWidths, ...fit });

    it("keeps one row at the default text size on a phone", () => {
      // Privat, Synlig and Åben for bud at 14pt: about 40, 42 and 86 wide.
      expect(room([40, 42, 86])).toBe(true);
    });

    it("stacks when the labels and their padding are wider than the track", () => {
      // The same labels at the largest accessibility size, about three times as wide.
      expect(room([124, 130, 266])).toBe(false);
    });

    it("counts the padding of every cell and of the track", () => {
      const padding = 3 * 2 * fit.cellPaddingHorizontal + 2 * fit.trackPadding;
      expect(room([80, 80, 358 - padding - 160])).toBe(true);
      expect(room([80, 80, 358 - padding - 159])).toBe(false);
    });

    it("rounds a measured width up, so a label is never a fraction too wide for its row", () => {
      const padding = 3 * 2 * fit.cellPaddingHorizontal + 2 * fit.trackPadding;
      expect(room([80, 80, 358 - padding - 160 + 0.2])).toBe(false);
    });

    it("stays one row until the track and every label have been measured", () => {
      expect(room([124, 130, null])).toBe(true);
      expect(room([124, 130, 266], null)).toBe(true);
    });

    it("lays the stacked cells under each other, each still a hit target tall", () => {
      const stacked = segmentedControlStyle(light, { kind: "text", stacked: true });
      expect(stacked.track.flexDirection).toBe("column");
      expect(stacked.cell.minHeight).toBe(light.size.hitTarget);
      expect(stacked.selected).toEqual(segmentedControlStyle(light, { kind: "text" }).selected);
      expect(segmentedControlStyle(light, { kind: "text" }).track.flexDirection).toBe("row");
    });
  });

  it("keeps every cell a hit target tall", () => {
    expect(segmentedControlStyle(light, { kind: "text" }).cell.minHeight).toBe(
      light.size.hitTarget,
    );
  });
});

describe("text tabs", () => {
  it("makes a short word a full hit target too", () => {
    expect(textTabsStyle(light).tab).toMatchObject({
      minHeight: light.size.hitTarget,
      minWidth: light.size.hitTarget,
    });
  });

  it("draws a 3 pt underline in the primary colour", () => {
    expect(textTabsStyle(light).underline).toMatchObject({
      height: 3,
      backgroundColor: light.color.contentPrimary,
    });
  });

  it("places the underline under the active tab once it is measured", () => {
    const layouts = { team: { x: 16, width: 40 }, decade: { x: 80, width: 48 } };
    expect(underlineFor(layouts, "decade")).toEqual({ x: 80, width: 48 });
    expect(underlineFor(layouts, "league")).toBeNull();
  });

  it("wraps the tabs onto a second line instead of running off the screen (Large text 6)", () => {
    expect(textTabsStyle(light).row).toMatchObject({
      flexWrap: "wrap",
      columnGap: light.space.xl,
      rowGap: 0,
    });
  });

  it("puts the underline under a tab on the second line too", () => {
    const rail = light.size.rail;
    expect(underlineTop({ x: 16, width: 40 }, rail)).toBeNull();
    expect(underlineTop({ x: 16, y: 0, width: 40, height: 44 }, rail)).toBe(44 - rail);
    expect(underlineTop({ x: 16, y: 44, width: 40, height: 44 }, rail)).toBe(88 - rail);
  });
});

describe("textFieldStyle", () => {
  it("marks focus with the primary colour and an error with danger", () => {
    const rest = textFieldStyle(light, { focused: false, error: false, multiline: false });
    const focused = textFieldStyle(light, { focused: true, error: false, multiline: false });
    const failed = textFieldStyle(light, { focused: true, error: true, multiline: false });
    expect(rest.box.borderColor).toBe("transparent");
    expect(focused.box.borderColor).toBe(light.color.contentPrimary);
    expect(failed.box.borderColor).toBe(light.color.danger);
    expect(rest.box.borderWidth).toBe(focused.box.borderWidth);
  });

  it("grows with its text and has no fixed height", () => {
    const style = textFieldStyle(light, { focused: false, error: false, multiline: true });
    expect(style.box).not.toHaveProperty("height");
    expect(style.box.minHeight).toBeGreaterThan(light.size.button);
  });
});

describe("amount field", () => {
  it("keeps digits only and drops leading zeros", () => {
    expect(sanitizeAmount("0650 kr")).toBe("650");
    expect(sanitizeAmount("12.5")).toBe("125");
    expect(sanitizeAmount("000")).toBe("0");
    expect(sanitizeAmount("abc")).toBe("");
  });

  it("speaks the label, the amount and the unit", () => {
    expect(amountLabel("Dit bud", "650", "kr")).toBe("Dit bud, 650 kr");
    expect(amountLabel("Dit bud", "", "kr")).toBe("Dit bud");
  });

  it("keeps the unit close to a short amount", () => {
    expect(amountFieldStyle(light).box.minWidth).toBe(light.size.button);
  });

  // A centred TextInput did not grow with its value and cut the first digit off 250.
  it("takes its width from a hidden copy of the amount, with room for the caret", () => {
    const style = amountFieldStyle(light);
    expect(style.sizer).toMatchObject({
      fontFamily: style.input.fontFamily,
      fontSize: style.input.fontSize,
      opacity: 0,
    });
    expect(style.sizer.paddingHorizontal).toBeGreaterThan(0);
    expect(style.input).toMatchObject({ position: "absolute", left: 0, right: 0 });
  });

  it("underlines the amount", () => {
    expect(amountFieldStyle(light).line).toMatchObject({
      borderBottomWidth: 3,
      borderBottomColor: light.color.contentPrimary,
    });
  });
});

describe("code field", () => {
  it("accepts digits up to the length", () => {
    expect(sanitizeCode("48 2-9x", 6)).toBe("4829");
    expect(sanitizeCode("123456789", 6)).toBe("123456");
  });

  it("marks the next empty cell active while focused", () => {
    expect(codeCells("482", 6, true).map((cell) => cell.active)).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
    ]);
    expect(codeCells("482", 6, false).some((cell) => cell.active)).toBe(false);
    expect(codeCells("482", 6, true).map((cell) => cell.digit)).toEqual([
      "4",
      "8",
      "2",
      "",
      "",
      "",
    ]);
  });

  it("shows no text of its own through the cells", () => {
    expect(codeFieldStyle(light).input.color).toBe("transparent");
  });

  it("borders the active cell only", () => {
    const style = codeFieldStyle(light);
    expect(style.cell.borderColor).toBe("transparent");
    expect(style.activeCell.borderColor).toBe(light.color.contentPrimary);
  });
});

describe("listRowStyle", () => {
  it("is a hairline row, never a card", () => {
    const { row } = listRowStyle(light, { tone: "neutral", twoLines: false });
    expect(row).toMatchObject({
      minHeight: light.size.row,
      borderBottomColor: light.color.borderSubtle,
    });
    expect(row).not.toHaveProperty("backgroundColor");
    expect(row).not.toHaveProperty("borderRadius");
  });

  it("is taller with a helper line", () => {
    expect(listRowStyle(light, { tone: "neutral", twoLines: true }).row.minHeight).toBe(
      light.size.rowTall,
    );
  });

  it("colours a destructive title with danger", () => {
    expect(listRowStyle(light, { tone: "danger", twoLines: false }).titleColor).toBe("danger");
    expect(listRowStyle(light, { tone: "neutral", twoLines: false }).titleColor).toBe(
      "contentPrimary",
    );
  });
});
