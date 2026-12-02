import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { avatarInitial, avatarStyle } from "@/ui/avatar-style";
import { bannerStyle } from "@/ui/banner-style";
import { progressBarStyle, progressValue } from "@/ui/progress-bar-style";
import { sheetStyle } from "@/ui/sheet-style";
import { toastStyle } from "@/ui/toast-style";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });

describe("sheetStyle", () => {
  it("rounds only the top and sits on the surface over the scrim", () => {
    const style = sheetStyle(light, { variant: "form", maxHeight: 700 });
    expect(style.panel).toMatchObject({
      backgroundColor: light.color.surface,
      borderTopLeftRadius: light.radius.xl,
      borderTopRightRadius: light.radius.xl,
    });
    expect(style.scrim.backgroundColor).toBe(light.color.scrim);
  });

  it("fills almost the whole screen as a door, and only as much as needed otherwise", () => {
    expect(sheetStyle(light, { variant: "door", maxHeight: 700 }).panel).toMatchObject({ flex: 1 });
    expect(sheetStyle(light, { variant: "form", maxHeight: 700 }).panel).toMatchObject({
      maxHeight: 700,
    });
    expect(sheetStyle(light, { variant: "confirm", maxHeight: 700 }).panel).not.toHaveProperty(
      "flex",
    );
  });
});

describe("bannerStyle", () => {
  it("tells the three kinds apart by icon, not by colour alone", () => {
    const icons = (["neutral", "error", "offline"] as const).map(
      (variant) => bannerStyle(light, { variant }).icon,
    );
    expect(new Set(icons).size).toBe(3);
    expect(bannerStyle(light, { variant: "error" }).iconColor).toBe("danger");
  });
});

describe("toastStyle", () => {
  it("is a dark pill in light mode and a light pill in dark mode", () => {
    expect(toastStyle(light, { variant: "neutral" }).pill.backgroundColor).toBe(
      light.color.fillPrimary,
    );
    expect(toastStyle(dark, { variant: "neutral" }).pill.backgroundColor).toBe(
      dark.color.fillPrimary,
    );
    expect(toastStyle(light, { variant: "error" }).pill.backgroundColor).toBe(light.color.danger);
  });
});

describe("toast action", () => {
  it("is a full hit target", () => {
    expect(toastStyle(light, { variant: "neutral" }).action).toMatchObject({
      minHeight: light.size.hitTarget,
      minWidth: light.size.hitTarget,
    });
  });
});

describe("avatar", () => {
  it("has the three sizes", () => {
    expect(
      (["sm", "md", "lg"] as const).map((size) => avatarStyle(light, { size }).box.width),
    ).toEqual([32, 48, 64]);
  });

  it("falls back to the first letter, upper case", () => {
    expect(avatarInitial("  øllgaard ")).toBe("Ø");
    expect(avatarInitial("")).toBe("?");
  });
});

describe("progress bar", () => {
  it("clamps the value between nothing and done", () => {
    expect(progressValue(3, 12)).toBe(0.25);
    expect(progressValue(20, 12)).toBe(1);
    expect(progressValue(-1, 12)).toBe(0);
    expect(progressValue(1, 0)).toBe(0);
  });

  it("fills with the primary colour on a quiet track", () => {
    const style = progressBarStyle(light);
    expect(style.track.backgroundColor).toBe(light.color.fillTertiary);
    expect(style.fill.backgroundColor).toBe(light.color.fillPrimary);
  });
});

describe("kit components hold no copy", () => {
  it("has no Danish letters in component code", () => {
    const dir = join(__dirname, "../src/ui");
    const offenders = readdirSync(dir).filter((file) => {
      const code = readFileSync(join(dir, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      return /["'`>][^"'`<>\n]*[æøåÆØÅ][^"'`<>\n]*["'`<]/.test(code);
    });
    expect(offenders).toEqual([]);
  });
});
