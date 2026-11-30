import { copy } from "@/locales";

export type BirthdayParts = { day: number; month: number; year: number };
export type BirthdayPart = keyof BirthdayParts;
export type WheelItem = { value: number; label: string };

const FIRST_YEAR = 1900;
/** Where the wheel opens when no date is set yet. */
const UNSET_AGE = 25;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

function parseIso(iso: string | null | undefined): BirthdayParts | null {
  const match = ISO_DATE.exec(iso ?? "");
  if (!match) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) {
    return null;
  }
  return { day, month, year };
}

/** `12. maj 1995`, or null when there is no date. */
export function birthdayLabel(iso: string | null | undefined): string | null {
  const parts = parseIso(iso);
  return parts
    ? copy.profile.birthday.date(parts.day, copy.profile.months[parts.month - 1] ?? "", parts.year)
    : null;
}

export function partsFromIso(iso: string | null | undefined, today: Date): BirthdayParts {
  return parseIso(iso) ?? { day: 1, month: 1, year: today.getUTCFullYear() - UNSET_AGE };
}

export function isoFromParts({ day, month, year }: BirthdayParts): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Changes one wheel and keeps the date real and not in the future. */
export function withPart(
  parts: BirthdayParts,
  part: BirthdayPart,
  value: number,
  today: Date,
): BirthdayParts {
  const next = { ...parts, [part]: value };
  if (next.year >= today.getUTCFullYear()) {
    next.year = today.getUTCFullYear();
    next.month = Math.min(next.month, today.getUTCMonth() + 1);
  }
  next.day = Math.min(next.day, daysIn(next.year, next.month));
  if (next.year === today.getUTCFullYear() && next.month === today.getUTCMonth() + 1) {
    next.day = Math.min(next.day, today.getUTCDate());
  }
  return next;
}

const range = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, index) => first + index);

const numbers = (values: number[]): WheelItem[] =>
  values.map((value) => ({ value, label: String(value) }));

export function birthdayColumns(
  parts: BirthdayParts,
  today: Date,
): Record<BirthdayPart, WheelItem[]> {
  return {
    day: numbers(range(1, daysIn(parts.year, parts.month))),
    month: copy.profile.months.map((label, index) => ({ value: index + 1, label })),
    year: numbers(range(FIRST_YEAR, today.getUTCFullYear())),
  };
}
