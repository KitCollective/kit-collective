import { describe, expect, it } from "vitest";
import { conditionSpoken } from "@/jersey-detail/condition-copy";
import { buildTheme } from "@/kit-theme/theme";
import { conditionAtPosition, stepCondition } from "@/ui/condition-scale-math";
import { conditionScaleStyle } from "@/ui/condition-scale-style";

// 4 pt of track padding on each side leaves ten cells of 35 pt.
const WIDTH = 358;
const PADDING = 4;
const CELL = 35;
const middleOf = (condition: number) => PADDING + CELL * (condition - 1) + CELL / 2;

describe("ConditionScale position", () => {
  it("picks the cell under the finger", () => {
    for (let condition = 1; condition <= 10; condition += 1) {
      expect(conditionAtPosition(middleOf(condition), WIDTH, PADDING)).toBe(condition);
    }
  });

  it("stays on the scale when the finger leaves the track", () => {
    expect(conditionAtPosition(-40, WIDTH, PADDING)).toBe(1);
    expect(conditionAtPosition(0, WIDTH, PADDING)).toBe(1);
    expect(conditionAtPosition(WIDTH, WIDTH, PADDING)).toBe(10);
    expect(conditionAtPosition(WIDTH + 90, WIDTH, PADDING)).toBe(10);
  });

  it("picks nothing before the track has a width", () => {
    expect(conditionAtPosition(100, 0, PADDING)).toBeNull();
  });
});

describe("ConditionScale screen reader adjustment", () => {
  it("moves one step and stops at the ends", () => {
    expect(stepCondition(7, "increment")).toBe(8);
    expect(stepCondition(7, "decrement")).toBe(6);
    expect(stepCondition(10, "increment")).toBe(10);
    expect(stepCondition(1, "decrement")).toBe(1);
  });

  it("starts from an end when nothing is chosen", () => {
    expect(stepCondition(null, "increment")).toBe(1);
    expect(stepCondition(null, "decrement")).toBe(10);
  });

  it("speaks the value with its scale", () => {
    expect(conditionSpoken(8)).toBe("8 af 10");
    expect(conditionSpoken(null)).toBe("Ikke valgt");
  });
});

describe("ConditionScale recipe", () => {
  const light = buildTheme({ scheme: "light", reduceMotion: false });
  const dark = buildTheme({ scheme: "dark", reduceMotion: false });

  it("keeps every cell at least a hit target tall", () => {
    expect(conditionScaleStyle(light).cell.minHeight).toBeGreaterThanOrEqual(44);
  });

  it("marks the choice with a raised cell, never a dark fill", () => {
    expect(conditionScaleStyle(light).thumb.backgroundColor).toBe(light.color.surface);
    expect(conditionScaleStyle(dark).thumb.backgroundColor).toBe(dark.color.fillTertiary);
  });

  it("grows the chosen number, and not with reduce motion", () => {
    const still = buildTheme({ scheme: "light", reduceMotion: true });
    expect(conditionScaleStyle(light).chosenScale).toBe(1.15);
    expect(conditionScaleStyle(still).chosenScale).toBe(1);
  });
});
