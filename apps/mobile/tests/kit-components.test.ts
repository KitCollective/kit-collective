import { describe, expect, it } from "vitest";
import { collectionToolRowStyle } from "@/collection/collection-tool-row-style";
import { buildTheme } from "@/kit-theme/theme";
import { buttonStyle } from "@/ui/button-style";
import { crestInitial, crestStyle } from "@/ui/crest-style";
import { emptyStateStyle } from "@/ui/empty-state-style";
import { iconButtonStyle } from "@/ui/icon-button-style";
import { jerseyPhotoImageStyle, jerseyPhotoStyle } from "@/ui/jersey-photo-style";
import { jerseyTileBadge, jerseyTileLabel, jerseyTileStyle } from "@/ui/jersey-tile-style";
import { isLargeText } from "@/ui/large-text";
import { pressStyle } from "@/ui/pressable-style";
import { screenHeaderStyle } from "@/ui/screen-header-style";
import { skeletonStyle } from "@/ui/skeleton-style";
import { statusPillStyle } from "@/ui/status-pill-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const reduced = buildTheme({ scheme: "light", reduceMotion: true });
const both = [
  ["light", light],
  ["dark", dark],
] as const;

describe("press feedback", () => {
  it("shrinks to the theme's press scale only while pressed", () => {
    expect(pressStyle(light, { pressed: true })).toEqual({ transform: [{ scale: 0.97 }] });
    expect(pressStyle(light, { pressed: false })).toEqual({ transform: [{ scale: 1 }] });
  });

  it("does not shrink when motion is reduced", () => {
    expect(pressStyle(reduced, { pressed: true })).toEqual({ transform: [{ scale: 1 }] });
  });
});

describe("buttonStyle", () => {
  it.each(both)("fills each variant from the %s theme", (_name, theme) => {
    const fills = (["primary", "secondary", "destructive", "text"] as const).map((variant) => {
      const style = buttonStyle(theme, { variant, state: "rest" });
      return [style.container.backgroundColor, style.labelColor];
    });
    expect(fills).toEqual([
      [theme.color.fillPrimary, "contentInverse"],
      [theme.color.fillSecondary, "contentPrimary"],
      [theme.color.danger, "contentInverse"],
      ["transparent", "contentPrimary"],
    ]);
  });

  it("looks unavailable when disabled, whatever the variant", () => {
    const primary = buttonStyle(light, { variant: "primary", state: "disabled" });
    expect(primary.container.backgroundColor).toBe(light.color.fillSecondary);
    expect(primary.labelColor).toBe("contentDisabled");
  });

  it("is at least a hit target tall and may grow with the text", () => {
    for (const variant of ["primary", "secondary", "destructive", "text"] as const) {
      const { container } = buttonStyle(light, { variant, state: "rest" });
      expect(container.minHeight).toBeGreaterThanOrEqual(light.size.hitTarget);
      expect(container).not.toHaveProperty("height");
    }
  });

  it("has a small pill that sits inside an attention bar with room around it", () => {
    const small = buttonStyle(light, { variant: "primary", state: "rest", size: "small" });
    const compact = buttonStyle(light, { variant: "primary", state: "rest", size: "compact" });
    expect(small.container.minHeight).toBe(light.size.buttonSmall);
    expect(small.container.minHeight).toBeLessThan(compact.container.minHeight);
    expect(small.container.minHeight).toBeLessThanOrEqual(
      light.size.hitTarget - 2 * light.space.xs,
    );
    expect(small.container.backgroundColor).toBe(light.color.fillPrimary);
    expect(small.labelVariant).toBe("headingSm");
    expect(small.target?.minHeight).toBe(light.size.hitTarget);
  });
});

describe("iconButtonStyle", () => {
  it.each(both)("is a full hit target in every variant (%s)", (_name, theme) => {
    for (const variant of ["plain", "soft", "filled"] as const) {
      const { container } = iconButtonStyle(theme, { variant });
      expect(container.width).toBeGreaterThanOrEqual(44);
      expect(container.height).toBeGreaterThanOrEqual(44);
    }
    expect(iconButtonStyle(theme, { variant: "filled" })).toMatchObject({
      container: { backgroundColor: theme.color.fillPrimary },
      iconColor: "contentInverse",
    });
    // Back, close and the actions on a jersey photo share the soft look (Opstramning rule 1).
    expect(iconButtonStyle(theme, { variant: "soft" }).container.backgroundColor).toBe(
      theme.color.fillSecondary,
    );
  });
});

describe("crestStyle", () => {
  it("keeps the letter fallback at one size, as it is a mark in a fixed circle", () => {
    const style = crestStyle(light, { size: "sm", plate: false, hasMark: false });
    expect(style.letterScales).toBe(false);
  });

  it("takes its size from the theme", () => {
    expect(crestStyle(light, { size: "lg", plate: false, hasMark: true }).box).toMatchObject({
      width: 40,
      height: 40,
    });
  });

  it("adds a light plate only in dark, and only when asked", () => {
    const plateIn = (theme: typeof light, plate: boolean) =>
      crestStyle(theme, { size: "md", plate, hasMark: true }).box.backgroundColor;
    expect(plateIn(dark, true)).toBe(dark.color.contentPrimary);
    expect(plateIn(dark, false)).toBeUndefined();
    expect(plateIn(light, true)).toBeUndefined();
  });

  it("falls back to a filled circle with the first letter", () => {
    const fallback = crestStyle(light, { size: "sm", plate: false, hasMark: false });
    expect(fallback.box).toMatchObject({
      backgroundColor: light.color.fillTertiary,
      borderRadius: light.radius.pill,
    });
    expect(crestInitial(" arsenal ")).toBe("A");
    expect(crestInitial("Ørsted")).toBe("Ø");
    expect(crestInitial("")).toBe("");
  });
});

describe("jerseyPhotoStyle", () => {
  it("sizes the photo by its frame, not by the picture's own pixels", () => {
    expect(jerseyPhotoImageStyle).toMatchObject({ width: "100%", height: "100%" });
  });

  it("keeps the 4:5 shape and rounds by variant", () => {
    const radiusOf = (variant: "tile" | "hero" | "thumb" | "strip") =>
      jerseyPhotoStyle(light, { variant }).borderRadius;
    expect(jerseyPhotoStyle(light, { variant: "tile" }).aspectRatio).toBe(4 / 5);
    expect([radiusOf("tile"), radiusOf("hero"), radiusOf("thumb"), radiusOf("strip")]).toEqual([
      14, 0, 8, 0,
    ]);
  });
});

describe("statusPillStyle", () => {
  it.each(both)("is the attention colour with its own text colour (%s)", (_name, theme) => {
    const style = statusPillStyle(theme);
    expect(style.container.backgroundColor).toBe(theme.color.attention);
    expect(style.textColor).toBe("onAttention");
  });
});

describe("skeletonStyle", () => {
  it("pulses unless motion is reduced", () => {
    expect(skeletonStyle(light, { shape: "tile" }).pulseTo).toBe(0.5);
    expect(skeletonStyle(reduced, { shape: "tile" }).pulseTo).toBe(1);
  });

  it("takes the shape of what is loading", () => {
    expect(skeletonStyle(light, { shape: "tile" }).box.aspectRatio).toBe(4 / 5);
    expect(skeletonStyle(light, { shape: "crest" }).box).toMatchObject({ width: 20, height: 20 });
  });
});

describe("emptyStateStyle and screenHeaderStyle", () => {
  it("keeps the empty state left aligned over a rail", () => {
    const style = emptyStateStyle(light);
    expect(style.container.alignItems).toBe("flex-start");
    expect(style.rail).toMatchObject({ height: 3, backgroundColor: light.color.rail });
  });

  it("lets the rail and hangers span the whole width inside the left-aligned column", () => {
    expect(emptyStateStyle(light).art).toEqual({ alignSelf: "stretch" });
  });

  it("spaces the header by token", () => {
    expect(screenHeaderStyle(light).container).toMatchObject({
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: light.space.lg,
    });
  });
});

describe("jersey tile", () => {
  it("names the jersey with everything the tile shows", () => {
    expect(
      jerseyTileLabel({ club: "Arsenal", season: "11/12", detail: "Henry 12", pill: "2 bud" }),
    ).toBe("Arsenal, 11/12, Henry 12, 2 bud");
    expect(jerseyTileLabel({ club: "Italien", season: "2006" })).toBe("Italien, 2006");
  });

  it("says that a private jersey is private", () => {
    expect(jerseyTileLabel({ club: "Italien", season: "2006", isPrivate: true })).toBe(
      "Italien, 2006, Privat",
    );
  });

  it("shows one badge only: what waits for the Collector wins over the lock", () => {
    expect(jerseyTileBadge({ isPrivate: true })).toEqual({ kind: "lock" });
    expect(jerseyTileBadge({ isPrivate: true, pill: "2 bud" })).toEqual({
      kind: "pill",
      label: "2 bud",
      tone: "attention",
    });
    expect(jerseyTileBadge({ isPrivate: false })).toBeNull();
  });

  it("keeps the lock a small disc where the pill sits", () => {
    for (const [, theme] of both) {
      expect(jerseyTileStyle(theme).lock).toMatchObject({
        position: "absolute",
        top: 8,
        left: 8,
        padding: 4,
        backgroundColor: theme.color.fillPrimary,
      });
    }
  });

  it("keeps club and season on one line at ordinary text sizes", () => {
    const style = jerseyTileStyle(light);
    expect(style.leadRow.flexDirection).toBe("row");
    expect(style.clubLines).toBe(1);
  });

  it("stacks club and season with large text, so neither is cut off", () => {
    const style = jerseyTileStyle(light, { largeText: true });
    expect(style.leadRow).toMatchObject({ flexDirection: "column", alignItems: "flex-start" });
    expect(style.clubLines).toBeUndefined();
    expect(style.club).not.toHaveProperty("flex");
  });

  it("shares its column and keeps the pill on the photo", () => {
    const style = jerseyTileStyle(light);
    expect(style.container.flex).toBe(1);
    expect(style.pill).toMatchObject({ position: "absolute", top: 8, left: 8 });
  });
});

describe("large text", () => {
  it("starts above the largest ordinary iOS size", () => {
    expect(isLargeText(1)).toBe(false);
    expect(isLargeText(1.353)).toBe(false);
    expect(isLargeText(1.786)).toBe(true);
  });

  it("draws Samling's tool row as 40 pills in 44 targets that wrap with large text", () => {
    const style = collectionToolRowStyle(light);
    expect(style.row).toMatchObject({ flexDirection: "row", flexWrap: "wrap" });
    expect(style.pill.minHeight).toBe(40);
    expect(style.search.minHeight).toBe(40);
    expect(style.target.minHeight).toBe(light.size.hitTarget);
    expect(style.pill.backgroundColor).toBe(light.color.fillSecondary);
    expect(style.search.flexGrow).toBe(1);
  });

  it("lets a screen title shrink inside its header instead of breaking mid-word", () => {
    expect(screenHeaderStyle(light).titleText).toEqual({ flexShrink: 1 });
  });
});
