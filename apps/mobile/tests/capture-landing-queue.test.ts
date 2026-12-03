import { describe, expect, it } from "vitest";
import {
  emptyLandingQueue,
  LANDING_BACKLOG,
  type LandingQueue,
  landingDuration,
  landingFinished,
  piecesFound,
} from "../src/capture/landingQueue";

const noReads = new Set<string>();
const moving = { reduced: false, sorting: true, reading: noReads, heroWaitOver: false };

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
    queue = landingFinished(queue, moving);
    queue = found(queue, ["first", ...ids]);

    expect(queue.waiting.length).toBeLessThanOrEqual(LANDING_BACKLOG);
    expect(queue.landed).toEqual(["j4", "j3", "j2", "j1", "j0", "first"]);
    expect(queue.playing?.draftId).toBe("j5");
  });

  it("keeps the full moment when many jerseys arrive at once, the rest landing after it", () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 2 }, (_, index) => `j${index}`);
    let queue = found(emptyLandingQueue(), ids);
    expect(queue.playing).toEqual({ draftId: "j0", mode: "hero" });

    queue = landingFinished(queue, moving);
    expect(queue.waiting.length).toBeLessThanOrEqual(LANDING_BACKLOG);
    expect(queue.playing?.mode).toBe("fast");
  });

  it("lands no row behind the first jersey while it has its moment", () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 4 }, (_, index) => `j${index}`);
    let queue = found(emptyLandingQueue(), ["j0"]);
    queue = found(queue, ids);

    expect(queue.playing).toEqual({ draftId: "j0", mode: "hero" });
    expect(queue.landed).toEqual([]);

    queue = landingFinished(queue, moving);
    expect(queue.landed).toContain("j0");
    expect(queue.waiting.length).toBeLessThanOrEqual(LANDING_BACKLOG);
  });

  it("turns the first jersey into its card only once Vision has read it", () => {
    const reading = { ...moving, reading: new Set(["a", "b"]) };
    let queue = found(emptyLandingQueue(), ["a", "b"], reading);
    expect(queue.playing).toBeNull();
    expect(queue.landed).toEqual([]);

    queue = found(queue, ["a", "b"], { ...moving, reading: new Set(["b"]) });
    expect(queue.playing).toEqual({ draftId: "a", mode: "hero" });
  });

  it("gives the moment to the first jersey read, and lands nothing before it", () => {
    const ids = Array.from({ length: LANDING_BACKLOG + 3 }, (_, index) => `j${index}`);
    const allReading = { ...moving, reading: new Set(ids) };
    let queue = found(emptyLandingQueue(), ids, allReading);
    expect(queue.landed).toEqual([]);
    expect(queue.waiting).toEqual(ids);

    const j2Read = { ...moving, reading: new Set(ids.filter((id) => id !== "j2")) };
    queue = found(queue, ids, j2Read);
    expect(queue.playing).toEqual({ draftId: "j2", mode: "hero" });
  });

  it("goes on without the moment when the first read takes too long", () => {
    const reading = { ...moving, reading: new Set(["a", "b"]) };
    let queue = found(emptyLandingQueue(), ["a", "b"], reading);
    queue = found(queue, ["a", "b"], { ...reading, heroWaitOver: true });

    expect(queue.playing).toEqual({ draftId: "a", mode: "fast" });
  });

  it("only changes state under reduce motion: every jersey lands at once", () => {
    const reduced = { ...moving, reduced: true };
    const queue = found(emptyLandingQueue(), ["a", "b"], reduced);

    expect(queue.playing).toBeNull();
    expect(queue.landed).toEqual(["b", "a"]);
  });

  it("does not hold the rows back once sorting has ended with nothing playing", () => {
    const done = { ...moving, sorting: false };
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
