import {
  JERSEY_CONDITION_MAX,
  JERSEY_CONDITION_MIN,
  JERSEY_CONDITIONS,
  type JerseyCondition,
} from "@kit/domain";

/** Five stars; each half star is one point of the 1–10 condition. */
export const STAR_COUNT = 5;

export type StarFill = "full" | "half" | "empty";

/** What a condition means in one word, so 9 reads as a jersey's state and not a review. */
export type ConditionBand = "worn" | "used" | "good" | "veryGood" | "nearlyNew" | "asNew";

const BANDS: Record<JerseyCondition, ConditionBand> = {
  1: "worn",
  2: "worn",
  3: "used",
  4: "used",
  5: "good",
  6: "good",
  7: "veryGood",
  8: "veryGood",
  9: "nearlyNew",
  10: "asNew",
};

export function conditionBand(value: JerseyCondition): ConditionBand {
  return BANDS[value];
}

/** The nearest condition on the scale. */
function clampCondition(value: number): JerseyCondition {
  const clamped = Math.min(Math.max(value, JERSEY_CONDITION_MIN), JERSEY_CONDITION_MAX);
  return JERSEY_CONDITIONS[clamped - 1] ?? JERSEY_CONDITION_MIN;
}

/** The condition under a finger `x` points from the left edge of the first star. */
export function conditionAtPosition(x: number, starWidth: number): JerseyCondition {
  return clampCondition(Math.ceil((x / starWidth) * 2));
}

/** How much of the star at `index` (0–4) a condition fills. */
export function starFill(value: number | null, index: number): StarFill {
  const halves = (value ?? 0) - index * 2;
  return halves >= 2 ? "full" : halves === 1 ? "half" : "empty";
}

/** The star (0–4) that holds a condition's last half. */
export function starOf(value: JerseyCondition): number {
  return Math.ceil(value / 2) - 1;
}

/** One screen reader step. With nothing chosen it starts from the end it steps away from. */
export function stepCondition(
  value: JerseyCondition | null,
  action: "increment" | "decrement",
): JerseyCondition {
  const up = action === "increment";
  if (value === null) {
    return up ? JERSEY_CONDITION_MIN : JERSEY_CONDITION_MAX;
  }
  return clampCondition(value + (up ? 1 : -1));
}
