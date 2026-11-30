import { describe, expect, it } from "vitest";
import { forwardOrOpen, jerseyRailStyle, railLayout } from "@/collection/jersey-rail-style";
import { buildTheme } from "@/kit-theme/theme";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const reduced = buildTheme({ scheme: "light", reduceMotion: true });

describe("forwardOrOpen", () => {
  it("brings a jersey forward first and opens it on the next press", () => {
    expect(forwardOrOpen(null, "a")).toEqual({ forward: "a", open: null });
    expect(forwardOrOpen("a", "a")).toEqual({ forward: "a", open: "a" });
  });

  it("moves forward to another jersey without opening it", () => {
    expect(forwardOrOpen("a", "b")).toEqual({ forward: "b", open: null });
  });
});

describe("railLayout", () => {
  it("lines the slices up with an even gap", () => {
    const { slices } = railLayout(light, 3, null);
    const [first, second, third] = slices;
    expect(second!.x - first!.x).toBe(third!.x - second!.x);
    expect(second!.x).toBeGreaterThan(first!.x + first!.width);
    expect(slices.every((slice) => !slice.isForward)).toBe(true);
  });

  it("widens the forward jersey and makes the neighbours after it give way", () => {
    const rest = railLayout(light, 3, null);
    const forward = railLayout(light, 3, 1);
    const extra = forward.slices[1]!.width - rest.slices[1]!.width;
    expect(extra).toBeGreaterThan(0);
    expect(forward.slices[0]!.x).toBe(rest.slices[0]!.x);
    expect(forward.slices[1]!.x).toBe(rest.slices[1]!.x);
    expect(forward.slices[2]!.x).toBe(rest.slices[2]!.x + extra);
    expect(forward.width).toBe(rest.width + extra);
    expect(forward.captionLeft).toBe(forward.slices[1]!.x);
  });

  it("raises the whole row to the forward jersey's 4:5 height", () => {
    const forward = railLayout(light, 3, 2);
    expect(forward.height).toBe(forward.slices[2]!.width / light.size.tileAspect);
    expect(forward.height).toBeGreaterThan(railLayout(light, 3, null).height);
  });

  it("keeps every slice a full hit target", () => {
    for (const slice of railLayout(light, 4, null).slices) {
      expect(slice.width).toBeGreaterThanOrEqual(44);
    }
  });
});

describe("jerseyRailStyle", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("hangs the slices on the clothes rail (%s)", (_name, theme) => {
    const style = jerseyRailStyle(theme);
    expect(style.rail.height).toBe(theme.size.rail);
    expect(style.rail.backgroundColor).toBe(theme.color.rail);
  });

  it("moves with transform and opacity, and only fades with reduce motion", () => {
    expect(jerseyRailStyle(light).motion.moves).toEqual(["transform"]);
    expect(jerseyRailStyle(light).motion.enterFrom.transform).toBeDefined();
    expect(jerseyRailStyle(reduced).motion.moves).toBe("none");
    expect(jerseyRailStyle(reduced).motion.enterFrom).toEqual({ opacity: 0 });
  });
});
