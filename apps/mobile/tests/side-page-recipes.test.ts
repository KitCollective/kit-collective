import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { jerseyOfferTileLabel, jerseyOfferTileStyle } from "@/ui/jersey-offer-tile-style";
import { seasonItemStyle, seasonTabsStyle } from "@/ui/season-tabs-style";
import { textStyle } from "@/ui/text-style";
import { wishTileStyle } from "@/ui/wish-tile-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const both = [
  ["light", light],
  ["dark", dark],
] as const;

describe("SeasonTabs: one season item", () => {
  it.each([true, false])("is one line that never shrinks (selected: %s)", (selected) => {
    const { item, text } = seasonItemStyle(light, { selected });

    expect(text.numberOfLines).toBe(1);
    expect(item.flexShrink).toBe(0);
    expect(item.minHeight).toBeGreaterThanOrEqual(light.size.hitTarget);
    expect(item).not.toHaveProperty("height");
    expect(item).not.toHaveProperty("width");
    expect(item).not.toHaveProperty("maxWidth");
  });

  it("sets the chosen season dark and heavy, the others quiet and lighter", () => {
    expect(seasonItemStyle(light, { selected: true }).text).toMatchObject({
      variant: "seasonMd",
      color: "contentPrimary",
      quiet: false,
    });
    expect(seasonItemStyle(light, { selected: false }).text).toMatchObject({
      variant: "seasonMd",
      color: "contentSecondary",
      quiet: true,
    });
    expect(textStyle(light, { variant: "seasonMd", quiet: true }).fontFamily).toContain("_600");
    expect(textStyle(light, { variant: "seasonMd" }).fontFamily).toContain("_800");
  });

  it.each(both)("is a row that never wraps, with a hairline under it (%s)", (_name, theme) => {
    const { frame, row, underline } = seasonTabsStyle(theme);

    expect(row.flexWrap).toBe("nowrap");
    expect(row).not.toHaveProperty("height");
    expect(frame.borderBottomColor).toBe(theme.color.borderSubtle);
    expect(frame.borderBottomWidth).toBeGreaterThan(0);
    expect(underline.height).toBe(theme.size.rail);
    expect(underline.backgroundColor).toBe(theme.color.contentPrimary);
  });
});

describe("JerseyTile offer", () => {
  it("puts its one mark top-left on the photo", () => {
    const { mark } = jerseyOfferTileStyle(light);

    expect(mark).toMatchObject({ position: "absolute", top: light.space.sm, left: light.space.sm });
    expect(mark).not.toHaveProperty("bottom");
    expect(mark).not.toHaveProperty("right");
  });

  const card = {
    season: "11/12",
    size: "str. M",
    detail: "Hjemme, Henry 12",
    owner: "mads_k, København",
  };

  it("says everything it shows, and that the jersey is open for bids", () => {
    expect(jerseyOfferTileLabel({ ...card, mark: "Åben for bud" })).toBe(
      "11/12, str. M, Hjemme, Henry 12, mads_k, København, Åben for bud",
    );
  });

  it("says nothing of bids for a jersey that is not open", () => {
    expect(jerseyOfferTileLabel(card)).toBe("11/12, str. M, Hjemme, Henry 12, mads_k, København");
  });
});

describe("WishTile", () => {
  it.each(both)("is a grid cell with a grey outline on a quiet ground (%s)", (_name, theme) => {
    const style = wishTileStyle(theme);

    expect(style.container.flex).toBe(1);
    expect(style.frame).toMatchObject({
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
    });
    expect(style.stroke).toBe(theme.color.rail);
  });

  it("draws the neutral wish jersey and nothing else", () => {
    const svg = readFileSync(new URL("../src/ui/neutral-wish-jersey.svg", import.meta.url), "utf8");

    // The two paths of the Paper node "Neutral ønske-trøje".
    expect([...svg.matchAll(/<(\w+)/g)].map((match) => match[1])).toEqual(["svg", "path", "path"]);
    expect(svg).toContain('d="M86.500 60 V52 q9 -3 9 -11 q0 -9 -9 -9 q-8 0 -9 8"');
    expect(svg).toContain(
      'd="M66 62 Q86.500 80 107 62 L141 75 L157 106 L135 116 L128 102 V182 H45 V102 L38 116 L16 106 L32 75 Z"',
    );
    // No colour of its own: the stroke takes the theme's.
    expect(svg).not.toMatch(/#[0-9a-f]{3,8}/i);
    expect([...svg.matchAll(/stroke="([^"]+)"/g)].map((match) => match[1])).toEqual([
      "currentColor",
      "currentColor",
    ]);
  });
});
