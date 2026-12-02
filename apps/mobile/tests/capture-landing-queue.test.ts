import { describe, expect, it } from "vitest";
import {
  emptyLandingQueue,
  LANDING_BACKLOG,
  type LandingQueue,
  landingDuration,
  landingFinished,
  piecesFound,
} from "../src/capture/landingQueue";

const moving = { reduced: false, sorting: true };

function found(queue: LandingQueue, ids: string[], options = moving): LandingQueue {
  return piecesFound(queue, ids, options);
}

describe("jerseys landing on the sorting screen", () => {
  it("gives the first jersey of the run the full moment", () => {
    const queue = found(emptyLandingQueue(), ["a"]);

    expect(queue.playing).toEqual({ draftId: "a", mode: "hero" });
    expect(queue.landed).toEqual([]);
  });

  it("takes the later jerseys the same way, fast, one after another", () => {
    let queue = found(emptyLandingQueue(), ["a", "b", "c"]);
    expect(queue.playing).toEqual({ draftId: "a", mode: "hero" });
    expect(queue.waiting).toEqual(["b", "c"]);

    queue = landingFinished(queue, moving);
    expect(queue.playing).toEqual({ draftId: "b", mode: "fast" });

    queue = landingFinished(queue, moving);
    queue = landingFinished(queue, moving);
    expect(queue.playing).toBeNull();
    expect(queue.landed).toEqual(["c", "b", "a"]);
  });

  it("lands new rows at the top", () => {
    let queue = found(emptyLandingQueue(), ["a"]);
    queue = landingFinished(queue, moving);
    queue = landingFinished(found(queue, ["a", "b"]), moving);

    expect(queue.landed).toEqual(["b", "a"]);
  });

  it("keeps the fast path under a second", () => {
    expect(landingDuration("fast")).toBeLessThan(1000);
    expect(landingDuration("instant")).toBe(0);
    expect(landingDuration("hero")).toBeGreaterThan(landingDuration("fast"));
  });

  it("never lets a long queue hold back what Vision has found: the backlog lands at once", () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 5 }, (_, index) => `j${index}`);
    let queue = found(emptyLandingQueue(), ["first"]);
    queue = found(queue, ["first", ...ids]);

    expect(queue.waiting.length).toBeLessThanOrEqual(LANDING_BACKLOG);
    expect(queue.landed).toEqual(["j4", "j3", "j2", "j1", "j0"]);
    expect(queue.playing?.draftId).toBe("first");
  });

  it("skips the full moment when many jerseys arrive at once", () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 2 }, (_, index) => `j${index}`);

    expect(found(emptyLandingQueue(), ids).playing?.mode).toBe("fast");
  });

  it("only changes state under reduce motion: every jersey lands at once", () => {
    const reduced = { reduced: true, sorting: true };
    const queue = found(emptyLandingQueue(), ["a", "b"], reduced);

    expect(queue.playing).toBeNull();
    expect(queue.landed).toEqual(["b", "a"]);
  });

  it("does not hold the rows back once sorting has ended with nothing playing", () => {
    const done = { reduced: false, sorting: false };
    const queue = found(emptyLandingQueue(), ["a", "b"], done);

    expect(queue.playing?.mode).toBe("fast");
    expect(queue.playing?.draftId).toBe("a");
  });

  it("shows the piles of an earlier visit as rows straight away", () => {
    const queue = emptyLandingQueue(["a", "b"]);

    expect(queue.landed).toEqual(["b", "a"]);
    expect(found(queue, ["a", "b"]).playing).toBeNull();
  });

  it("forgets a jersey that is gone, also when it is the one playing", () => {
    let queue = found(emptyLandingQueue(), ["a", "b"]);
    queue = found(queue, ["b"]);

    expect(queue.playing).toEqual({ draftId: "b", mode: "fast" });
    expect(queue.waiting).toEqual([]);
  });
});
