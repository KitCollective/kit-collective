/** Danish words around the 1–10 condition scale (UI only). */
export const CONDITION_TITLE = "Stand";
export const CONDITION_HINT = "1 er slidt, 10 er som ny";
export const CONDITION_LOW_END = "Slidt";
export const CONDITION_HIGH_END = "Som ny";
/** Caption under the large number in a facts row. */
export const CONDITION_OF_TEN = "Stand af 10";

/** How a list or a one-line summary names it. */
export function conditionInList(condition: number): string {
  return `stand ${condition}`;
}

/** What a screen reader says for the value. */
export function conditionSpoken(condition: number | null): string {
  return condition === null ? "Ikke valgt" : `${condition} af 10`;
}
