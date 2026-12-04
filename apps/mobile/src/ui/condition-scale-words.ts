import type { JerseyCondition } from "@kit/domain";
import { copy } from "@/locales";
import { conditionBand } from "./condition-scale-math";

const words = () => copy.jerseyDetail.condition;

/** The one word under the stars, or the ask while nothing is chosen. */
export function conditionWord(value: JerseyCondition | null): string {
  return value === null ? words().choose : words().words[conditionBand(value)];
}

/** "9/10" under the stars; nothing while nothing is chosen. */
export function conditionScaleNumber(value: JerseyCondition | null): string | null {
  return value === null ? null : words().outOfTen(value);
}

/** The stars' value for a screen reader: "9 af 10, næsten som ny". */
export function conditionScaleSpoken(value: JerseyCondition | null): string {
  return value === null ? words().notChosen : words().spokenWithWord(value, conditionWord(value));
}
