import {
  JERSEY_CONDITION_MAX,
  JERSEY_CONDITION_MIN,
  JERSEY_CONDITIONS,
  type JerseyCondition,
} from "@kit/domain";

/** The condition under a finger `x` points into the track, or null before the track is measured. */
export function conditionAtPosition(
  x: number,
  width: number,
  padding: number,
): JerseyCondition | null {
  const cell = (width - padding * 2) / JERSEY_CONDITIONS.length;
  if (cell <= 0) {
    return null;
  }
  const index = Math.floor((x - padding) / cell);
  return JERSEY_CONDITIONS[Math.min(Math.max(index, 0), JERSEY_CONDITIONS.length - 1)] ?? null;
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
  return JERSEY_CONDITIONS[value - 1 + (up ? 1 : -1)] ?? value;
}
