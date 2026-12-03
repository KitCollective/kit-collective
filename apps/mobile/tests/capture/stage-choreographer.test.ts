import { describe, expect, it } from "vitest";
import { LANDING_BACKLOG } from "../../src/capture/landingQueue";
import {
  type Beat,
  type BeatPace,
  beatEndsAt,
  beginBeat,
  nextChangeAt,
  receive,
  STAGE_PACE,
  type StageEvent,
  tick,
} from "../../src/capture/stageChoreographer";

const rows: BeatPace = { floorMs: 450, budgetMs: 6000, minOnScreenMs: 0, cycleMs: null };

function answer(key: string): StageEvent<string> {
  return { type: "answer", key, value: `read ${key}` };
}

function keys(beat: Beat<string>): string[] {
  return beat.landed.map((landing) => landing.key);
}

/** Moves the beat on tick by tick, the way the screen's timer would. */
function runUntil(beat: Beat<string>, until: number, every = 16): Beat<string> {
  let next = beat;
  for (let now = 0; now <= until; now += every) {
    next = tick(next, now);
  }
  return tick(next, until);
}

describe("the stage choreographer: the backend fills a queue, the screen empties it", () => {
  it("lands a burst of answers one at a time, a floor apart", () => {
    let beat = beginBeat<string>(rows, 0, { total: 3 });
    beat = receive(beat, [answer("a"), answer("b"), answer("c")], 0);

    expect(keys(beat)).toEqual(["a"]);
    expect(keys(tick(beat, 449))).toEqual(["a"]);
    expect(keys(tick(beat, 450))).toEqual(["a", "b"]);
    expect(beat.landed[0]).toEqual({ key: "a", outcome: "read", value: "read a", at: 0 });
    expect(tick(beat, 900).landed.map((landing) => landing.at)).toEqual([0, 450, 900]);
  });

  it("lands an answer that arrives after a rest at once", () => {
    let beat = beginBeat<string>(rows, 0, { total: 2 });
    beat = receive(beat, [answer("a")], 0);
    beat = receive(beat, [answer("b")], 2000);

    expect(beat.landed.map((landing) => landing.at)).toEqual([0, 2000]);
  });

  it("lands the same schedule however often the screen ticks", () => {
    let beat = beginBeat<string>(rows, 0, { total: 4 });
    beat = receive(beat, ["a", "b", "c", "d"].map(answer), 0);

    const often = runUntil(beat, 2000, 7);
    const once = tick(beat, 2000);

    expect(once.landed).toEqual(often.landed);
    expect(once.count).toBe(often.count);
  });

  it("tells the screen when the next landing or counter step is due", () => {
    let beat = beginBeat<string>(rows, 0, { total: 3 });
    expect(nextChangeAt(beat)).toBeNull();

    beat = receive(beat, [answer("a"), answer("b"), answer("c")], 0);
    expect(nextChangeAt(beat)).toBe(450);

    beat = tick(beat, 450);
    expect(nextChangeAt(beat)).toBe(900);
    expect(nextChangeAt(tick(beat, 900))).toBeNull();
  });

  it("forgets an answer it already has", () => {
    let beat = beginBeat<string>(rows, 0, { total: 1 });
    beat = receive(beat, [answer("a"), answer("a")], 0);
    beat = receive(beat, [answer("a")], 1000);

    expect(keys(tick(beat, 5000))).toEqual(["a"]);
  });

  it("only adds: a second grouping wave lands below what has landed", () => {
    let beat = beginBeat<string>(rows, 0, { total: 2 });
    beat = tick(receive(beat, [answer("a"), answer("b")], 0), 1000);
    beat = receive(beat, [answer("c"), answer("d")], 1000);

    expect(beat.total).toBe(4);
    expect(keys(tick(beat, 5000))).toEqual(["a", "b", "c", "d"]);
  });
});

describe("the backlog", () => {
  it(`lands at once what waits beyond ${LANDING_BACKLOG}, oldest first`, () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 4 }, (_, index) => `j${index}`);
    let beat = beginBeat<string>(rows, 0, { total: ids.length });
    beat = receive(beat, ids.map(answer), 0);

    expect(keys(beat)).toEqual(["j0", "j1", "j2", "j3"]);
    expect(beat.waiting).toBe(LANDING_BACKLOG);
  });

  it("keeps pacing the rest after a backlog has landed", () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 2 }, (_, index) => `j${index}`);
    let beat = beginBeat<string>(rows, 0, { total: ids.length });
    beat = receive(beat, ids.map(answer), 0);

    expect(beat.landed).toHaveLength(2);
    expect(tick(beat, 449).landed).toHaveLength(2);
    expect(tick(beat, 450).landed).toHaveLength(3);
  });
});

describe("failures land too", () => {
  it("lands a failed or timed-out read as an unknown jersey in its turn, never ahead of the queue", () => {
    let beat = beginBeat<string>(rows, 0, { total: 3 });
    beat = receive(beat, [answer("a"), answer("b"), { type: "failed", key: "c" }], 0);

    beat = tick(beat, 900);
    expect(beat.landed.map((landing) => [landing.key, landing.outcome, landing.at])).toEqual([
      ["a", "read", 0],
      ["b", "read", 450],
      ["c", "unknown", 900],
    ]);
  });

  it("keeps a read that has landed when the same jersey later fails", () => {
    let beat = beginBeat<string>(rows, 0, { total: 1 });
    beat = receive(beat, [answer("a")], 0);
    beat = receive(beat, [{ type: "failed", key: "a" }], 500);

    expect(beat.landed).toEqual([{ key: "a", outcome: "read", value: "read a", at: 0 }]);
  });
});

describe("the metered counter", () => {
  const prepare = STAGE_PACE.prepare;

  it("follows the real count one step per floor, never jumping", () => {
    let beat = beginBeat<string>(prepare, 0, { total: 7 });
    beat = receive(beat, [{ type: "progress", count: 4 }], 0);

    expect(beat.count).toBe(1);
    expect(tick(beat, prepare.floorMs - 1).count).toBe(1);
    expect(tick(beat, prepare.floorMs).count).toBe(2);
    expect(tick(beat, 10_000).count).toBe(4);
  });

  it("never goes backwards", () => {
    let beat = beginBeat<string>(prepare, 0, { total: 7 });
    beat = tick(receive(beat, [{ type: "progress", count: 5 }], 0), 10_000);
    beat = receive(beat, [{ type: "progress", count: 2 }], 10_000);

    expect(tick(beat, 20_000).count).toBe(5);
  });

  it("never counts past the total", () => {
    let beat = beginBeat<string>(prepare, 0, { total: 3 });
    beat = receive(beat, [{ type: "progress", count: 9 }], 0);

    expect(tick(beat, 60_000).count).toBe(3);
  });

  it("counts landed answers at the same pace, even when a backlog lands at once", () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 4 }, (_, index) => `j${index}`);
    let beat = beginBeat<string>(rows, 0, { total: ids.length });
    beat = receive(beat, ids.map(answer), 0);

    expect(beat.landed).toHaveLength(4);
    expect(beat.count).toBe(1);
    expect(tick(beat, rows.floorMs).count).toBe(2);
  });

  it("takes a few photos at the full floor", () => {
    let beat = beginBeat<string>(prepare, 0, { total: 7 });
    beat = receive(beat, [{ type: "progress", count: 7 }], 0);

    expect(tick(beat, 6 * prepare.floorMs - 1).count).toBe(6);
    expect(tick(beat, 6 * prepare.floorMs).count).toBe(7);
  });

  it("shrinks the floor with volume: 100 photos take no longer than the budget on screen", () => {
    let beat = beginBeat<string>(prepare, 0, { total: 100 });
    beat = receive(beat, [{ type: "progress", count: 100 }], 0);

    expect(tick(beat, prepare.budgetMs).count).toBe(100);
    expect(tick(beat, prepare.budgetMs / 2).count).toBeLessThan(100);
    expect(prepare.budgetMs).toBeLessThanOrEqual(8000);
  });

  it("counts in steps of more than one only when single steps would outrun the frame rate", () => {
    let beat = beginBeat<string>(prepare, 0, { total: 1000 });
    beat = receive(beat, [{ type: "progress", count: 1000 }], 0);

    let previous = beat.count;
    let biggest = 0;
    for (let now = 0; now <= prepare.budgetMs; now += 1) {
      beat = tick(beat, now);
      biggest = Math.max(biggest, beat.count - previous);
      expect(beat.count).toBeGreaterThanOrEqual(previous);
      previous = beat.count;
    }
    expect(beat.count).toBe(1000);
    expect(biggest).toBeLessThan(10);
  });
});

describe("the beat gate", () => {
  const breathing: BeatPace = { floorMs: 500, budgetMs: 8000, minOnScreenMs: 1000, cycleMs: 2000 };

  it("keeps the beat while the backend is still working", () => {
    let beat = beginBeat<string>(breathing, 0, { total: 1 });
    beat = tick(receive(beat, [{ type: "progress", count: 1 }], 0), 9000);

    expect(beatEndsAt(beat)).toBeNull();
  });

  it("keeps the beat until its minimum time on screen has passed", () => {
    const quick: BeatPace = { ...breathing, cycleMs: null, minOnScreenMs: 1500 };
    let beat = beginBeat<string>(quick, 100, { total: 1 });
    beat = receive(beat, [{ type: "progress", count: 1 }, { type: "done" }], 200);

    expect(beatEndsAt(beat)).toBe(1600);
  });

  it("ends the beat at the end of its loop's current cycle", () => {
    let beat = beginBeat<string>(breathing, 0, { total: 1 });
    beat = receive(beat, [{ type: "progress", count: 1 }, { type: "done" }], 2500);

    expect(beatEndsAt(beat)).toBe(4000);
  });

  it("follows a loop that started before the beat did", () => {
    let beat = beginBeat<string>(breathing, 3000, { total: 1, loopStartedAt: 500 });
    beat = receive(beat, [{ type: "done" }], 3000);

    expect(beatEndsAt(beat)).toBe(4500);
  });

  it("keeps the beat while answers still wait to land or the counter is behind", () => {
    let beat = beginBeat<string>(rows, 0, { total: 3 });
    beat = receive(beat, [answer("a"), answer("b"), answer("c"), { type: "done" }], 0);
    expect(beatEndsAt(beat)).toBeNull();

    beat = tick(beat, 900);
    expect(beatEndsAt(beat)).toBe(900);
  });

  it("ends a beat the backend had nothing for once its time has passed", () => {
    const beat = receive(beginBeat<string>(breathing, 0, { total: 0 }), [{ type: "done" }], 10);

    expect(beatEndsAt(beat)).toBe(2000);
  });
});

describe("reduce motion", () => {
  it("lands every answer at once and ends the beat without waiting for a loop", () => {
    const breathing: BeatPace = { ...rows, minOnScreenMs: 0, cycleMs: 2000 };
    let beat = beginBeat<string>(breathing, 0, { total: 3, reduced: true });
    beat = receive(beat, [answer("a"), answer("b"), answer("c"), { type: "done" }], 300);

    expect(keys(beat)).toEqual(["a", "b", "c"]);
    beat = tick(beat, 10_000);
    expect(beat.count).toBe(3);
    expect(beatEndsAt(beat)).not.toBeNull();
    expect(beatEndsAt(beat)).not.toBe(2000);
  });
});

describe("the paces locked in the design system", () => {
  it("meters prepare at about half a second, stack names at about 0.3 s and rows at about 0.45 s", () => {
    expect(STAGE_PACE.prepare.floorMs).toBe(500);
    expect(STAGE_PACE.stacks.floorMs).toBe(300);
    expect(STAGE_PACE.rows.floorMs).toBe(450);
    expect(STAGE_PACE.prepare.cycleMs).toBe(2000);
  });
});
