import { describe, expect, it } from "vitest";
import {
  birthdayColumns,
  birthdayLabel,
  isoFromParts,
  partsFromIso,
  withPart,
} from "../src/profile/birthday";

const today = new Date("2026-11-29T12:00:00.000Z");

describe("birthdayLabel", () => {
  it("writes the date the Danish way", () => {
    expect(birthdayLabel("1995-05-12")).toBe("12. maj 1995");
  });

  it("has nothing to show without a date", () => {
    expect(birthdayLabel(null)).toBeNull();
    expect(birthdayLabel("not a date")).toBeNull();
  });
});

describe("birthday parts", () => {
  it("round-trips an ISO date", () => {
    expect(isoFromParts(partsFromIso("1995-05-12", today))).toBe("1995-05-12");
  });

  it("opens an unset date on a plausible adult age", () => {
    expect(partsFromIso(null, today)).toEqual({ day: 1, month: 1, year: 2001 });
  });

  it("pulls the day back when the month is shorter", () => {
    expect(withPart({ day: 31, month: 1, year: 2000 }, "month", 2, today)).toEqual({
      day: 29,
      month: 2,
      year: 2000,
    });
    expect(withPart({ day: 29, month: 2, year: 2000 }, "year", 2001, today).day).toBe(28);
  });

  it("never goes past today", () => {
    expect(withPart({ day: 31, month: 12, year: 2025 }, "year", 2026, today)).toEqual({
      day: 29,
      month: 11,
      year: 2026,
    });
  });

  it("offers the days of the chosen month, twelve months and years up to now", () => {
    const columns = birthdayColumns({ day: 1, month: 2, year: 2001 }, today);
    expect(columns.day).toHaveLength(28);
    expect(columns.month.map((item) => item.label).slice(4, 5)).toEqual(["maj"]);
    expect(columns.year[0]?.value).toBe(1900);
    expect(columns.year.at(-1)?.value).toBe(2026);
  });
});
