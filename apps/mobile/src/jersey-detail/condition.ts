import { copy } from "@/locales";

/** What a screen reader says for the 1–10 condition, chosen or not. */
export function conditionSpoken(condition: number | null): string {
  return condition === null
    ? copy.jerseyDetail.condition.notChosen
    : copy.jerseyDetail.condition.spoken(condition);
}
