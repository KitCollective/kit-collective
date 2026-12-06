import { JERSEY_SIZES } from "@kit/domain";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { sizeFromSegment, sizeSegmentOptions, sizeSegmentValue } from "@/ui/size-segment-options";
import { sizeSegmentStyle } from "@/ui/size-segment-style";

describe("SizeSegment options", () => {
  it("lists XS to XXL in order, with the size labels", () => {
    const options = sizeSegmentOptions({ testIDPrefix: "detail-size" });
    expect(options.map((option) => option.value)).toEqual([...JERSEY_SIZES]);
    expect(options.map((option) => option.label)).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
    expect(options.map((option) => option.testID)).toEqual(
      JERSEY_SIZES.map((size) => `detail-size-${size}`),
    );
  });

  it("puts Alle first when the picker is a filter", () => {
    const options = sizeSegmentOptions({ allLabel: "Alle", testIDPrefix: "wish-size" });
    expect(options.map((option) => option.value)).toEqual(["all", ...JERSEY_SIZES]);
    expect(options[0]).toEqual({ value: "all", label: "Alle", testID: "wish-size-all" });
  });

  it("uses the shared size words", () => {
    const options = sizeSegmentOptions({});
    expect(options.map((option) => option.label)).toEqual(
      JERSEY_SIZES.map((size) => copy.labels.size[size]),
    );
    expect(options.every((option) => option.testID === undefined)).toBe(true);
  });
});

describe("SizeSegment value", () => {
  it("round-trips every size", () => {
    for (const size of JERSEY_SIZES) {
      expect(sizeFromSegment(sizeSegmentValue(size, false))).toBe(size);
      expect(sizeFromSegment(sizeSegmentValue(size, true))).toBe(size);
    }
  });

  it("selects nothing for no size, or Alle when the picker has it", () => {
    expect(sizeSegmentValue(null, false)).toBe("");
    expect(sizeSegmentValue(null, true)).toBe("all");
    expect(sizeFromSegment("all")).toBeNull();
    expect(sizeFromSegment("")).toBeNull();
  });
});

describe("SizeSegment chips", () => {
  const theme = buildTheme({ scheme: "light", reduceMotion: false });

  it("wraps onto more lines instead of squeezing a size", () => {
    expect(sizeSegmentStyle(theme, { selected: false }).row).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
    });
  });

  it("grows with its text and is never shorter or narrower than a hit target", () => {
    const { cell } = sizeSegmentStyle(theme, { selected: false });
    expect(cell.minHeight).toBe(theme.size.hitTarget);
    expect(cell.minWidth).toBe(theme.size.hitTarget);
    expect(cell).not.toHaveProperty("height");
    expect(cell).not.toHaveProperty("width");
  });

  it("marks the chosen size with an ink outline, like the Type choices", () => {
    expect(sizeSegmentStyle(theme, { selected: true }).cell.borderColor).toBe(
      theme.color.contentPrimary,
    );
    expect(sizeSegmentStyle(theme, { selected: false }).cell.borderColor).toBe("transparent");
  });
});
