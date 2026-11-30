import { isJerseyCondition, type JerseyCondition } from "@kit/domain";

/** Drafts saved on the phone before the 1–10 scale hold the old words. */
const BEFORE_THE_SCALE: Record<string, JerseyCondition> = { new: 10, used: 7, worn: 4 };

/** The `condition` column of a local capture draft (TEXT) as a condition, or null. */
export function readStoredCondition(value: string | null): JerseyCondition | null {
  if (!value) {
    return null;
  }
  const number = Number(value);
  return isJerseyCondition(number) ? number : (BEFORE_THE_SCALE[value] ?? null);
}
