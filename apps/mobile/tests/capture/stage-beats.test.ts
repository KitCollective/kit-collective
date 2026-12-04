import { describe, expect, it } from "vitest";
import {
  cycleBoundaryAfter,
  nextSheet,
  PICKED_CARDS,
  pickedFlights,
  pileRest,
  pileTickDue,
  STACK_CARDS,
  stackFlights,
  stageFlowStep,
  stageText,
  stageTiming,
  waitLineShown,
} from "../../src/capture/stageBeats";
import { buildTheme } from "../../src/kit-theme/theme";

const motion = buildTheme({ scheme: "light", reduceMotion: false }).motion;
const reducedMotion = buildTheme({ scheme: "light", reduceMotion: true }).motion;
const timing = stageTiming(motion);

describe("stageTiming: every move from theme.motion, none longer than 350 ms", () => {
  it("takes lift, flight, settle, tick and stagger from the theme's tokens", () => {
    expect(timing.lift).toBe(motion.deck.duration);
    expect(timing.fly).toBe(motion.pileToJersey.fastFly);
    expect(timing.settle).toBe(motion.duration.quick);
    expect(timing.tick).toBe(motion.deck.duration);
    expect(timing.stagger).toBe(motion.duration.quick);
  });

  it("keeps each single move at or under 350 ms", () => {
    for (const move of [timing.lift, timing.fly, timing.settle, timing.tick, timing.fade]) {
      expect(move).toBeLessThanOrEqual(350);
    }
  });

  it("breathes on a 2 s loop", () => {
    expect(timing.cycle).toBe(2000);
  });
});

describe("pickedFlights: beat 1, the picked photos fly one by one onto the pile", () => {
  it("lifts first, then sends one photo every ~180 ms", () => {
    const plan = pickedFlights(4, timing);
    expect(plan.cards).toBe(4);
    expect(plan.flyAt).toEqual([200, 380, 560, 740]);
  });

  it("ends when the last photo has landed and settled", () => {
    const plan = pickedFlights(4, timing);
    expect(plan.endsAt).toBe(740 + timing.fly + timing.settle);
  });

  it("draws at most a pile's worth of cards; the counter counts the rest", () => {
    expect(pickedFlights(100, timing).cards).toBe(PICKED_CARDS);
  });

  it("shrinks the stagger with volume so beat 1 never drags", () => {
    const plan = pickedFlights(100, timing);
    const last = plan.flyAt[plan.flyAt.length - 1] ?? 0;
    expect(last - timing.lift).toBeLessThanOrEqual(1800);
    expect(plan.flyAt).toEqual([...plan.flyAt].sort((a, b) => a - b));
  });

  it("fades every photo in at once under reduce motion", () => {
    const plan = pickedFlights(5, stageTiming(reducedMotion));
    expect(new Set(plan.flyAt)).toEqual(new Set([0]));
    expect(plan.endsAt).toBe(stageTiming(reducedMotion).fade);
  });

  it("has nothing to fly with no photos", () => {
    expect(pickedFlights(0, timing)).toEqual({ cards: 0, flyAt: [], endsAt: 0 });
  });
});

describe("pileRest: a pile laid by hand", () => {
  it("gives each card a small, steady tilt and offset", () => {
    expect(pileRest(0)).toEqual(pileRest(0));
    for (let index = 0; index < 20; index += 1) {
      const rest = pileRest(index);
      expect(Math.abs(rest.rotate)).toBeLessThanOrEqual(6);
      expect(Math.abs(rest.x)).toBeLessThanOrEqual(4);
    }
  });

  it("lays every card straight under reduce motion", () => {
    expect(pileRest(3, { reduced: true })).toEqual({ x: 0, y: 0, rotate: 0 });
  });
});

describe("pileTickDue: beat 2, the top photo gets its tick and goes to the back", () => {
  const due = { ticks: 3, cycled: 1, ticking: false, cards: 7 };

  it("ticks the next photo when one more is ready and none is moving", () => {
    expect(pileTickDue({ ...due, reduced: false })).toBe(true);
    expect(pileTickDue({ ...due, ticking: true, reduced: false })).toBe(false);
    expect(pileTickDue({ ...due, cycled: 3, reduced: false })).toBe(false);
    expect(pileTickDue({ ...due, cards: 0, reduced: false })).toBe(false);
  });

  it("under reduce motion the pile stands still: only the number changes", () => {
    expect(pileTickDue({ ...due, reduced: true })).toBe(false);
    expect(pileTickDue({ ...due, ticks: 7, cycled: 0, reduced: true })).toBe(false);
  });
});

describe("cycleBoundaryAfter: loops end only at the end of a cycle", () => {
  it("waits for the running cycle to finish", () => {
    expect(cycleBoundaryAfter({ loopStartedAt: 1000, cycleMs: 2000, now: 3500 })).toBe(5000);
  });

  it("ends at once on a boundary", () => {
    expect(cycleBoundaryAfter({ loopStartedAt: 1000, cycleMs: 2000, now: 5000 })).toBe(5000);
  });

  it("ends at once with no loop (reduce motion)", () => {
    expect(cycleBoundaryAfter({ loopStartedAt: null, cycleMs: 2000, now: 3500 })).toBe(3500);
  });
});

describe("stackFlights: beat 3, photos fly from the pile into one stack per jersey", () => {
  it("sends the photos stack by stack, one at a time", () => {
    const plan = stackFlights([2, 1], 0, timing);
    expect(plan.flights.map(({ stack, photo }) => [stack, photo])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
    ]);
    expect(plan.flights.map((flight) => flight.flyAt)).toEqual([0, 180, 360]);
    expect(plan.endsAt).toBe(360 + timing.fly + timing.settle);
  });

  it("flies the loose photos last, onto their own stack", () => {
    const plan = stackFlights([1], 2, timing);
    expect(plan.flights.map(({ stack }) => stack)).toEqual([0, 1, 1]);
  });

  it("draws only the top cards of a big stack", () => {
    const plan = stackFlights([9], 0, timing);
    expect(plan.flights).toHaveLength(STACK_CARDS);
  });

  it("keeps many stacks within the budget", () => {
    const plan = stackFlights(
      Array.from({ length: 40 }, () => 3),
      0,
      timing,
    );
    const last = plan.flights[plan.flights.length - 1]?.flyAt ?? 0;
    expect(last).toBeLessThanOrEqual(2400);
  });

  it("lets every stack appear at once under reduce motion", () => {
    const plan = stackFlights([2, 2], 1, stageTiming(reducedMotion));
    expect(new Set(plan.flights.map((flight) => flight.flyAt))).toEqual(new Set([0]));
  });
});

describe("waitLineShown: one waiting line after 5 s of grouping", () => {
  it("shows only once grouping has run 5 s", () => {
    expect(waitLineShown({ findingSince: 1000, now: 5999 })).toBe(false);
    expect(waitLineShown({ findingSince: 1000, now: 6000 })).toBe(true);
    expect(waitLineShown({ findingSince: null, now: 99_000 })).toBe(false);
  });
});

describe("nextSheet: condition first, then size", () => {
  it("moves on to size once condition is done or skipped", () => {
    expect(nextSheet("condition", "done")).toBe("size");
    expect(nextSheet("condition", "skip")).toBe("size");
  });

  it("closes after size", () => {
    expect(nextSheet("size", "done")).toBe("closed");
    expect(nextSheet("size", "skip")).toBe("closed");
    expect(nextSheet("closed", "done")).toBe("closed");
  });
});

describe("stageText: title and counter per beat", () => {
  it("counts photos onto the pile in beat 1", () => {
    expect(stageText({ beat: "picked", total: 7, count: 3, stacks: 0, loose: 0 })).toEqual({
      title: "7 fotos valgt",
      counter: "3 af 7 i bunken",
    });
  });

  it("counts photos ready in beat 2", () => {
    expect(stageText({ beat: "prepare", total: 7, count: 2, stacks: 0, loose: 0 })).toEqual({
      title: "Gør 7 fotos klar",
      counter: "2 af 7",
    });
  });

  it("has no count while grouping runs, and counts jerseys once stacks form", () => {
    expect(stageText({ beat: "finding", total: 7, count: 7, stacks: 0, loose: 0 })).toEqual({
      title: "Finder dine trøjer",
      counter: "",
    });
    expect(stageText({ beat: "stacks", total: 7, count: 7, stacks: 3, loose: 1 })).toEqual({
      title: "Finder dine trøjer",
      counter: "3 trøjer fundet",
    });
  });
});

describe("stageFlowStep: the header bar across beats 1–3", () => {
  it("never goes back from one beat to the next", () => {
    const steps = [
      stageFlowStep({ beat: "picked", total: 5, count: 5, placed: 0 }),
      stageFlowStep({ beat: "prepare", total: 5, count: 0, placed: 0 }),
      stageFlowStep({ beat: "prepare", total: 5, count: 5, placed: 0 }),
      stageFlowStep({ beat: "finding", total: 5, count: 5, placed: 0 }),
      stageFlowStep({ beat: "stacks", total: 5, count: 5, placed: 5 }),
    ];
    expect(steps[0]).toEqual({ beat: "prepare", done: 0, total: 5 });
    expect(steps[2]).toEqual({ beat: "prepare", done: 5, total: 5 });
    expect(steps[3]).toEqual({ beat: "sorting", done: 0, total: 5 });
    expect(steps[4]).toEqual({ beat: "sorting", done: 5, total: 5 });
  });
});
