import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme, resolveScheme } from "@/kit-theme/theme";

const lock = readFileSync(path.resolve(__dirname, "../../../docs/design-system.md"), "utf8");

/** Rows of one table in the Trøjerummet revision, keyed by the token in the first cell. */
function tableRows(heading: string): string[][] {
  const start = lock.indexOf(`#### ${heading}`);
  expect(start, `missing section: ${heading}`).toBeGreaterThan(-1);
  const section = lock.slice(start, lock.indexOf("\n###", start + 4));
  return section
    .split("\n")
    .filter((line) => line.startsWith("| `"))
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
}

const tokenName = (cell: string) => cell.match(/`([^`]+)`/)?.[1] ?? "";
const colorValue = (cell: string) => cell.replaceAll("`", "").replaceAll(" ", "").toLowerCase();
const normalise = (value: string) => value.replaceAll(" ", "").toLowerCase().replace(/,0\./g, ",.");

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });

describe("Trøjerummet theme colours", () => {
  const rows = tableRows("Trøjerummet colour (semantic)");

  it("has exactly the colour tokens the design system lists", () => {
    const documented = rows.map((row) => tokenName(row[0] ?? "")).sort();
    expect(Object.keys(light.color).sort()).toEqual(documented);
    expect(Object.keys(dark.color).sort()).toEqual(documented);
  });

  it("uses the documented value in both modes", () => {
    for (const row of rows) {
      // SAFETY: the test above asserts that the documented names are exactly the theme keys.
      const name = tokenName(row[0] ?? "") as keyof typeof light.color;
      expect(normalise(light.color[name]), `light ${name}`).toBe(colorValue(row[1] ?? ""));
      expect(normalise(dark.color[name]), `dark ${name}`).toBe(colorValue(row[2] ?? ""));
    }
  });
});

describe("Trøjerummet theme scales", () => {
  it("has every type role in the design system", () => {
    const documented = tableRows("Trøjerummet type").map((row) => tokenName(row[0] ?? ""));
    expect(Object.keys(light.type).sort()).toEqual([...documented].sort());
  });

  it("carries the documented space, radius and size steps", () => {
    expect(Object.values(light.space)).toEqual([2, 4, 8, 12, 16, 24, 32, 48]);
    expect(light.radius).toEqual({ xs: 4, sm: 8, md: 12, lg: 14, xl: 24, pill: 999 });
    expect(light.size.hitTarget).toBe(44);
    expect(light.size.button).toBe(52);
    expect(light.size.row).toBe(56);
    expect(light.size.tileAspect).toBe(4 / 5);
  });

  it("has the four elevations and no others", () => {
    expect(Object.keys(light.elevation)).toEqual(["none", "selected", "overlay", "float"]);
  });

  it("is plain data that survives a JSON round trip", () => {
    for (const theme of [light, dark]) {
      expect(JSON.parse(JSON.stringify(theme))).toEqual(theme);
    }
  });

  it("does not let one caller's change reach another", () => {
    const first = buildTheme({ scheme: "light", reduceMotion: false });
    first.color.canvas = "changed";
    expect(buildTheme({ scheme: "light", reduceMotion: false }).color.canvas).not.toBe("changed");
  });
});

describe("Trøjerummet motion", () => {
  it("uses the documented values", () => {
    expect(light.motion.easing.out).toEqual([0.23, 1, 0.32, 1]);
    expect(light.motion.duration).toEqual({ press: 120, quick: 180, base: 220, slow: 600 });
    expect(light.motion.spring.sheet).toEqual({ duration: 300, dampingRatio: 0.8 });
    expect(light.motion.pressScale).toBe(0.97);
    expect(light.motion.distance).toEqual({
      rise: 8,
      drop: 24,
      swingDegrees: 3,
      stagger: 45,
      grow: 1.15,
    });
  });

  it("removes travel, scale and overshoot when motion is reduced", () => {
    const reduced = buildTheme({ scheme: "light", reduceMotion: true }).motion;
    expect(reduced.pressScale).toBe(1);
    expect(reduced.distance).toEqual({ rise: 0, drop: 0, swingDegrees: 0, stagger: 0, grow: 1 });
    for (const spring of Object.values(reduced.spring)) {
      expect(spring.dampingRatio).toBe(1);
    }
    expect(reduced.duration).toEqual(light.motion.duration);
  });

  it("names a haptic for each documented moment", () => {
    expect(light.haptic).toEqual({
      step: "selection",
      commit: "light",
      landing: "medium",
      success: "success",
      error: "error",
    });
  });
});

describe("resolveScheme", () => {
  it("follows the system when appearance is not chosen", () => {
    expect(resolveScheme(null, "dark")).toBe("dark");
    expect(resolveScheme(undefined, "light")).toBe("light");
  });

  it("prefers the Collector's choice over the system", () => {
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });

  it("falls back to light when nothing is known", () => {
    expect(resolveScheme(null, null)).toBe("light");
    expect(resolveScheme("unspecified", "unspecified")).toBe("light");
  });
});
