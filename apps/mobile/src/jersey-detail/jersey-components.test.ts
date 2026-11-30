import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { factsRowStyle } from "./facts-row-style";
import { jerseyBidRowStyle } from "./jersey-bid-row-style";
import { jerseyHeaderStyle } from "./jersey-header-style";
import { jerseyPageStyle, showsPinnedHeader } from "./jersey-page-style";
import { photoStripStyle } from "./photo-strip-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const both = [
  ["light", light],
  ["dark", dark],
] as const;

describe.each(both)("the own jersey page in %s", (_name, theme) => {
  it("shows the facts without a box", () => {
    const { row, column } = factsRowStyle(theme);

    for (const style of [row, column]) {
      expect(style).not.toHaveProperty("backgroundColor");
      expect(style).not.toHaveProperty("borderWidth");
      expect(style).not.toHaveProperty("borderRadius");
    }
  });

  it("underlines a missing fact as an action", () => {
    expect(factsRowStyle(theme).action).toEqual({
      borderBottomWidth: theme.size.rail,
      borderBottomColor: theme.color.contentPrimary,
    });
  });

  it("makes every header and fact target at least a hit target", () => {
    const header = jerseyHeaderStyle(theme);
    const { column } = factsRowStyle(theme);

    for (const target of [header.name, header.detail, header.season, column]) {
      expect(target.minHeight).toBeGreaterThanOrEqual(theme.size.hitTarget);
    }
    expect(header.detail.minWidth).toBeGreaterThanOrEqual(theme.size.hitTarget);
  });

  it("lets the header grow with large text", () => {
    const header = jerseyHeaderStyle(theme);

    expect(header.container.flexWrap).toBe("wrap");
    for (const part of Object.values(header)) {
      expect(part).not.toHaveProperty("height");
    }
  });

  it("keeps the season beside a club name that can wrap between its words", () => {
    // 390 wide: 358 between the edges, less crest (52), two gaps (24) and "2023/24" (131).
    const room = 358 - 52 - 24 - 131;
    const header = jerseyHeaderStyle(theme, { title: "FC København", fontScale: 1 });

    expect(header.text.flexBasis).toBeLessThanOrEqual(room);
  });

  it("moves the season down rather than break a long word of the name", () => {
    const short = jerseyHeaderStyle(theme, { title: "FC København", fontScale: 1 });
    const long = jerseyHeaderStyle(theme, { title: "Borussia Mönchengladbach", fontScale: 1 });
    const large = jerseyHeaderStyle(theme, { title: "FC København", fontScale: 2 });

    expect(long.text.flexBasis).toBeGreaterThan(358 - 52 - 24 - 131);
    expect(large.text.flexBasis).toBeGreaterThanOrEqual(2 * short.text.flexBasis - 1);
  });

  it("marks the bid row's action as waiting for the Collector, between hairlines", () => {
    const style = jerseyBidRowStyle(theme);

    expect(style.action.borderBottomColor).toBe(theme.color.attention);
    expect(style.row.borderTopColor).toBe(theme.color.borderSubtle);
    expect(style.row.borderBottomColor).toBe(theme.color.borderSubtle);
    expect(style.row.minHeight).toBeGreaterThanOrEqual(theme.size.hitTarget);
    expect(style.row).not.toHaveProperty("backgroundColor");
  });

  it("puts the pinned header on the canvas", () => {
    expect(jerseyPageStyle(theme, { topInset: 54, bottomInset: 83 }).pinned).toMatchObject({
      backgroundColor: theme.color.canvas,
      paddingTop: 54,
    });
  });
});

describe("photoStripStyle", () => {
  it("shows two photos edge to edge", () => {
    const style = photoStripStyle(light, { screenWidth: 390 });

    expect(style.item.width * 2 + style.content.gap).toBe(390);
    expect(style.content).not.toHaveProperty("paddingHorizontal");
  });
});

describe("showsPinnedHeader", () => {
  // A 390 wide screen gives a 4:5 photo 487.5 high.
  const input = { screenWidth: 390, photoAspect: 4 / 5, topInset: 54 };

  it("is hidden while the photo is under the status bar", () => {
    expect(showsPinnedHeader({ ...input, offset: 0 })).toBe(false);
    expect(showsPinnedHeader({ ...input, offset: 400 })).toBe(false);
  });

  it("appears once the photo has scrolled away", () => {
    expect(showsPinnedHeader({ ...input, offset: 434 })).toBe(true);
  });
});
