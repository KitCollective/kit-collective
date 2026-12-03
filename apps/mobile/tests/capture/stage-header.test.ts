import { describe, expect, it } from "vitest";
import { flowFraction, headerBack, sortingFlowStep } from "../../src/capture/stageHeader";

describe("flowFraction: one bar for the whole add flow", () => {
  it("fills 0–40 % while the photos get ready", () => {
    expect(flowFraction({ beat: "prepare", done: 0, total: 10 })).toBe(0);
    expect(flowFraction({ beat: "prepare", done: 5, total: 10 })).toBeCloseTo(0.2);
    expect(flowFraction({ beat: "prepare", done: 10, total: 10 })).toBeCloseTo(0.4);
  });

  it("fills 40–55 % while Vision sorts, so it never restarts after getting ready", () => {
    expect(flowFraction({ beat: "sorting", done: 0, total: 8 })).toBeCloseTo(0.4);
    expect(flowFraction({ beat: "sorting", done: 4, total: 8 })).toBeCloseTo(0.475);
    expect(flowFraction({ beat: "sorting", done: 8, total: 8 })).toBeCloseTo(0.55);
  });

  it("fills 55–95 % while the jerseys are read", () => {
    expect(flowFraction({ beat: "reading", done: 0, total: 4 })).toBeCloseTo(0.55);
    expect(flowFraction({ beat: "reading", done: 2, total: 4 })).toBeCloseTo(0.75);
    expect(flowFraction({ beat: "reading", done: 4, total: 4 })).toBeCloseTo(0.95);
  });

  it("is full on the finale whatever the counts say", () => {
    expect(flowFraction({ beat: "done", done: 0, total: 0 })).toBe(1);
  });

  it("stays at the start of a beat with nothing counted, and never runs past its end", () => {
    expect(flowFraction({ beat: "sorting", done: 0, total: 0 })).toBeCloseTo(0.4);
    expect(flowFraction({ beat: "reading", done: 9, total: 4 })).toBeCloseTo(0.95);
    expect(flowFraction({ beat: "prepare", done: -2, total: 4 })).toBe(0);
  });

  it("never goes down from one beat to the next", () => {
    const steps = [
      flowFraction({ beat: "prepare", done: 7, total: 7 }),
      flowFraction({ beat: "sorting", done: 0, total: 7 }),
      flowFraction({ beat: "sorting", done: 7, total: 7 }),
      flowFraction({ beat: "reading", done: 0, total: 3 }),
      flowFraction({ beat: "reading", done: 3, total: 3 }),
      flowFraction({ beat: "done", done: 3, total: 3 }),
    ];
    steps.slice(1).forEach((step, index) => {
      expect(step).toBeGreaterThanOrEqual(steps[index] ?? 0);
    });
  });
});

describe("sortingFlowStep: where the sorting screen is in the flow", () => {
  const row = (reading: boolean) => ({ reading });

  it("is sorting while photos are still in the deck, counting placed photos", () => {
    expect(sortingFlowStep({ placed: 3, total: 8, piles: [row(true)] })).toEqual({
      beat: "sorting",
      done: 3,
      total: 8,
    });
  });

  it("is reading once every photo is placed, counting the rows Vision has read", () => {
    expect(
      sortingFlowStep({ placed: 8, total: 8, piles: [row(false), row(true), row(false)] }),
    ).toEqual({ beat: "reading", done: 2, total: 3 });
  });
});

describe("headerBack: what the back button means", () => {
  it("continues in the background while Vision works", () => {
    expect(headerBack({ beat: "sorting", working: true })).toBe("background");
    expect(headerBack({ beat: "prepare", working: true })).toBe("background");
  });

  it("closes when nothing runs", () => {
    expect(headerBack({ beat: "reading", working: false })).toBe("close");
  });

  it("fades away on the finale", () => {
    expect(headerBack({ beat: "done", working: false })).toBe("hidden");
    expect(headerBack({ beat: "done", working: true })).toBe("hidden");
  });
});
