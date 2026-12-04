import { JERSEY_CONDITIONS } from "@kit/domain";
import { describe, expect, it } from "vitest";
import { conditionSpoken } from "@/jersey-detail/condition";
import { buildTheme } from "@/kit-theme/theme";
import { conditionAtPosition, starFill, stepCondition } from "@/ui/condition-scale-math";
import { conditionScaleStyle } from "@/ui/condition-scale-style";
import {
  conditionScaleNumber,
  conditionScaleSpoken,
  conditionWord,
} from "@/ui/condition-scale-words";

const STAR = 44;

describe("ConditionScale touch position", () => {
  it("gives one point per half star", () => {
    // The left half of the first star is 1, its right half 2, and so on.
    expect(conditionAtPosition(10, STAR)).toBe(1);
    expect(conditionAtPosition(30, STAR)).toBe(2);
    expect(conditionAtPosition(STAR + 10, STAR)).toBe(3);
    expect(conditionAtPosition(STAR * 4 + 10, STAR)).toBe(9);
    expect(conditionAtPosition(STAR * 4 + 30, STAR)).toBe(10);
  });

  it("puts the middle of a star in its left half", () => {
    expect(conditionAtPosition(STAR / 2, STAR)).toBe(1);
    expect(conditionAtPosition(STAR / 2 + 0.5, STAR)).toBe(2);
  });

  it("stays on the scale when the finger leaves the stars", () => {
    expect(conditionAtPosition(-40, STAR)).toBe(1);
    expect(conditionAtPosition(0, STAR)).toBe(1);
    expect(conditionAtPosition(STAR * 5, STAR)).toBe(10);
    expect(conditionAtPosition(STAR * 5 + 90, STAR)).toBe(10);
  });
});

describe("ConditionScale stars", () => {
  it("fills whole stars, then a half for an odd number", () => {
    expect([0, 1, 2, 3, 4].map((star) => starFill(7, star))).toEqual([
      "full",
      "full",
      "full",
      "half",
      "empty",
    ]);
    expect([0, 1, 2, 3, 4].map((star) => starFill(10, star))).toEqual(Array(5).fill("full"));
    expect([0, 1, 2, 3, 4].map((star) => starFill(1, star))).toEqual([
      "half",
      "empty",
      "empty",
      "empty",
      "empty",
    ]);
  });

  it("leaves every star empty while nothing is chosen", () => {
    expect([0, 1, 2, 3, 4].map((star) => starFill(null, star))).toEqual(Array(5).fill("empty"));
  });
});

describe("ConditionScale words", () => {
  it("names each value with one word", () => {
    const words = JERSEY_CONDITIONS.map((value) => conditionWord(value));
    expect(words).toEqual([
      "Slidt",
      "Slidt",
      "Brugt",
      "Brugt",
      "God",
      "God",
      "Meget god",
      "Meget god",
      "Næsten som ny",
      "Som ny",
    ]);
  });

  it("shows the number out of ten, and asks while nothing is chosen", () => {
    expect(conditionScaleNumber(9)).toBe("9/10");
    expect(conditionWord(null)).toBe("Vælg stand");
    expect(conditionScaleNumber(null)).toBeNull();
  });
});

describe("ConditionScale screen reader", () => {
  it("speaks the value with its word", () => {
    expect(conditionScaleSpoken(9)).toBe("9 af 10, næsten som ny");
    expect(conditionScaleSpoken(1)).toBe("1 af 10, slidt");
    expect(conditionScaleSpoken(null)).toBe("Ikke valgt");
  });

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

  it("keeps the short value for facts and lists", () => {
    expect(conditionSpoken(8)).toBe("8 af 10");
    expect(conditionSpoken(null)).toBe("Ikke valgt");
  });
});

describe("ConditionScale recipe", () => {
  const light = buildTheme({ scheme: "light", reduceMotion: false });
  const still = buildTheme({ scheme: "light", reduceMotion: true });

  it("makes every star a hit target", () => {
    expect(conditionScaleStyle(light).star.width).toBe(44);
    expect(conditionScaleStyle(light).star.minHeight).toBe(44);
  });

  it("grows the star under the finger to 1.1, and not with reduce motion", () => {
    expect(conditionScaleStyle(light).activeScale).toBe(1.1);
    expect(conditionScaleStyle(still).activeScale).toBe(1);
  });

  it("settles without overshoot", () => {
    expect(conditionScaleStyle(light).settle.dampingRatio).toBe(1);
  });
});
