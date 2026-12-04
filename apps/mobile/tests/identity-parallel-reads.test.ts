import { describe, expect, it } from "vitest";
import {
  IDENTITY_PARALLEL_READS,
  type IdentityReadSlots,
  pumpIdentityReads,
} from "../src/capture/identityDraftQueue";

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("identity reads of a run of jerseys", () => {
  it("reads several jerseys at once, never more than the limit", () => {
    const slots: IdentityReadSlots = { running: 0 };
    const queued = ["a", "b", "c", "d", "e"];
    const started: string[] = [];
    const start = () => {
      const next = queued.shift();
      if (!next) {
        return null;
      }
      started.push(next);
      return deferred().promise;
    };

    expect(pumpIdentityReads(slots, IDENTITY_PARALLEL_READS, start, () => undefined)).toBe(3);
    expect(started).toEqual(["a", "b", "c"]);
    expect(slots.running).toBe(3);
  });

  it("starts the next jersey as soon as one read ends", async () => {
    const slots: IdentityReadSlots = { running: 0 };
    const queued = ["a", "b", "c"];
    const reads = new Map<string, ReturnType<typeof deferred>>();
    const started: string[] = [];
    const start = () => {
      const next = queued.shift();
      if (!next) {
        return null;
      }
      started.push(next);
      const read = deferred();
      reads.set(next, read);
      return read.promise;
    };
    const pump = () => {
      pumpIdentityReads(slots, 2, start, pump);
    };

    pump();
    expect(started).toEqual(["a", "b"]);

    reads.get("b")?.resolve();
    await tick();
    expect(started).toEqual(["a", "b", "c"]);
    expect(slots.running).toBe(2);
  });

  it("frees the slot of a read that fails", async () => {
    const slots: IdentityReadSlots = { running: 0 };
    const queued = [Promise.reject(new Error("lost"))];
    let settled = 0;
    pumpIdentityReads(
      slots,
      3,
      () => queued.shift() ?? null,
      () => {
        settled += 1;
      },
    );
    await tick();

    expect(slots.running).toBe(0);
    expect(settled).toBe(1);
  });
});
