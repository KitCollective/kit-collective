import { describe, expect, it } from "vitest";
import { growOrder, rowsCounter } from "../../src/capture/stageBeats";
import {
  type BeatPace,
  beatEndsAt,
  beginBeat,
  READ_HANDOVER,
  receive,
  rowsHaveEnough,
  type StageEvent,
  tick,
} from "../../src/capture/stageChoreographer";

const stacks: BeatPace = { floorMs: 300, budgetMs: 6000, minOnScreenMs: 1760, cycleMs: null };
const prepare: BeatPace = { floorMs: 500, budgetMs: 8000, minOnScreenMs: 0, cycleMs: 2000 };

function answer(key: string): StageEvent<string> {
  return { type: "answer", key, value: `read ${key}` };
}

describe("rule 4: a beat hands over when the next beat has enough to show", () => {
  it("does not end while the backend works and the next beat has nothing", () => {
    let beat = beginBeat<string>(stacks, 0, { total: 10 });
    beat = receive(beat, [answer("a"), answer("b")], 100);

    expect(beatEndsAt(tick(beat, 10_000))).toBeNull();
  });

  it("ends once the next beat has enough, without waiting for the backend to finish", () => {
    let beat = beginBeat<string>(stacks, 0, { total: 10 });
    beat = receive(beat, [answer("a"), answer("b"), answer("c")], 2000);
    beat = receive(beat, { type: "enough" }, 2000);

    expect(beatEndsAt(beat)).toBe(2000);
  });

  it("still keeps its minimum time on screen", () => {
    let beat = beginBeat<string>(stacks, 0, { total: 10 });
    beat = receive(beat, { type: "enough" }, 500);

    expect(beatEndsAt(beat)).toBe(1760);
  });

  it("still lets its loop finish the cycle it is in", () => {
    let beat = beginBeat<never>(prepare, 0, { total: 100, loopStartedAt: 0 });
    beat = receive(beat, [{ type: "progress", count: 25 }, { type: "enough" }], 4500);

    expect(beatEndsAt(beat)).toBe(6000);
  });

  it("leaves what still waits in its queue to the next beat", () => {
    let beat = beginBeat<string>(stacks, 0, { total: 10 });
    beat = receive(beat, [answer("a"), answer("b"), answer("c"), answer("d")], 2000);
    beat = receive(beat, { type: "enough" }, 2000);

    expect(beat.waiting).toBeGreaterThan(0);
    expect(beatEndsAt(beat)).toBe(2000);
  });

  it("ends as before when its backend step is done first", () => {
    let beat = beginBeat<string>(stacks, 0, { total: 1 });
    beat = receive(beat, [answer("a"), { type: "done" }], 2000);

    expect(beatEndsAt(tick(beat, 2000))).toBe(2000);
  });
});

describe("rowsHaveEnough: beat 4 starts at 3 read jerseys, or all of them if fewer", () => {
  it("is locked at 3", () => {
    expect(READ_HANDOVER).toBe(3);
  });

  it("waits while fewer than 3 are read and more are coming", () => {
    expect(rowsHaveEnough({ read: 2, total: 12, final: false })).toBe(false);
    expect(rowsHaveEnough({ read: 2, total: 2, final: false })).toBe(false);
  });

  it("hands over at 3 read, however many are still being read or grouped", () => {
    expect(rowsHaveEnough({ read: 3, total: 34, final: false })).toBe(true);
  });

  it("hands over when every jersey is read and no more will come, even below 3", () => {
    expect(rowsHaveEnough({ read: 2, total: 2, final: true })).toBe(true);
    expect(rowsHaveEnough({ read: 1, total: 2, final: true })).toBe(false);
  });
});

describe("growOrder: late rows join below, rows already shown never move", () => {
  it("appends stacks found later, in the order they were found", () => {
    expect(growOrder(["a", "b"], ["a", "b", "c", "d"])).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps the order shown when the session lists its stacks differently", () => {
    expect(growOrder(["a", "b", "c"], ["c", "e", "a", "b"])).toEqual(["a", "b", "c", "e"]);
  });

  it("keeps a row that left the session, so nothing below it jumps up", () => {
    expect(growOrder(["a", "b", "c"], ["a", "c"])).toEqual(["a", "b", "c"]);
  });

  it("returns the same list when nothing is new, so the screen has no news", () => {
    const shown = ["a", "b"];
    expect(growOrder(shown, ["b", "a"])).toBe(shown);
  });

  it("lands late reads through the same queue, below the rows already landed", () => {
    const rows: BeatPace = { floorMs: 450, budgetMs: 6000, minOnScreenMs: 0, cycleMs: null };
    let beat = beginBeat<string>(rows, 0, { total: 2 });
    beat = receive(beat, [answer("a"), answer("b")], 0);
    beat = tick(beat, 1000);
    beat = receive(beat, [answer("b"), answer("a"), answer("late")], 1000);
    beat = tick(beat, 5000);

    expect(beat.landed.map((landing) => landing.key)).toEqual(["a", "b", "late"]);
    expect(beat.total).toBe(3);
  });
});

describe("rowsCounter: the counter says what is still arriving", () => {
  it("counts jerseys read of those found while reads or stacks still arrive", () => {
    expect(rowsCounter({ read: 12, total: 34, sides: 9, arriving: true })).toBe(
      "12 af 34 trøjer læst",
    );
    expect(rowsCounter({ read: 0, total: 1, sides: 0, arriving: true })).toBe("0 af 1 trøje læst");
  });

  it("sums up the jerseys and sides once everything is read", () => {
    expect(rowsCounter({ read: 34, total: 34, sides: 9, arriving: false })).toBe(
      "34 af 34 · 9 hold",
    );
  });
});
