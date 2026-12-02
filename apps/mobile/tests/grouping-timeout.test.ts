import { describe, expect, it } from "vitest";
import { groupingTimeoutMs } from "../src/capture/groupingSuggestRequest";

describe("how long the bulk overview waits for Vision", () => {
  it("keeps the short wait for a small pile", () => {
    expect(groupingTimeoutMs(2)).toBe(15_000);
    expect(groupingTimeoutMs(20)).toBe(15_000);
  });

  it("waits longer the more photos Vision has to sort", () => {
    expect(groupingTimeoutMs(40)).toBeGreaterThan(groupingTimeoutMs(20));
    expect(groupingTimeoutMs(104)).toBeGreaterThanOrEqual(90_000);
  });

  it("never waits for ever", () => {
    expect(groupingTimeoutMs(10_000)).toBeLessThanOrEqual(180_000);
  });
});
