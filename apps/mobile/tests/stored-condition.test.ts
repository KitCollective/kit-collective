import { describe, expect, it } from "vitest";
import { readStoredCondition } from "@/capture/storedCondition";

describe("condition read back from a draft on the phone", () => {
  it("reads 1 to 10", () => {
    expect(readStoredCondition("1")).toBe(1);
    expect(readStoredCondition("10")).toBe(10);
  });

  it("carries a draft saved before the scale over: new 10, used 7, worn 4", () => {
    expect(readStoredCondition("new")).toBe(10);
    expect(readStoredCondition("used")).toBe(7);
    expect(readStoredCondition("worn")).toBe(4);
  });

  it("drops anything else", () => {
    for (const value of [null, "", "0", "11", "7.5", "mint"]) {
      expect(readStoredCondition(value), String(value)).toBeNull();
    }
  });
});
