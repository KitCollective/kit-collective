import type { VisionJobResponse } from "@kit/api-contract";
import { describe, expect, it, vi } from "vitest";
import {
  draftStackReads,
  readsQuietMs,
  serverReadJob,
  serverReadWaits,
  stackReadsSettled,
} from "../../src/capture/use-confirm-grouping-reads";
import { runIdentityRead } from "../../src/capture/use-confirm-vision";

const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const job = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Two jerseys: draft A holds photos 1 and 2, draft B photo 3 (its id only in photoIdByUri). */
const state = {
  photoIdByUri: { "file:1": id(1), "file:2": id(2), "file:3": id(3) },
  drafts: [
    {
      id: "A",
      photos: [
        { uri: "file:1", photoId: id(1) },
        { uri: "file:2", photoId: id(2) },
      ],
    },
    { id: "B", photos: [{ uri: "file:3" }] },
  ],
};

describe("draftStackReads: the server's read of each stack, on the stage's jerseys", () => {
  it("puts each read on the jersey that holds exactly the stack's photos", () => {
    const reads = draftStackReads(state, [
      { photoIds: [id(2), id(1)], read: { jobId: job(1), status: "ready" } },
      { photoIds: [id(3)], read: { jobId: job(2), status: "pending" } },
    ]);

    expect(reads.get("A")).toEqual({ jobId: job(1), status: "ready" });
    expect(reads.get("B")).toEqual({ jobId: job(2), status: "pending" });
  });

  it("leaves out a stack still growing, and a jersey whose photos changed since", () => {
    const reads = draftStackReads(state, [
      // Grew on the phone: the server read photos 1 only.
      { photoIds: [id(1)], read: { jobId: job(1), status: "ready" } },
      // Still growing: no read yet.
      { photoIds: [id(3)] },
    ]);

    expect(reads.size).toBe(0);
  });
});

describe("stackReadsSettled: every stack the server reads has an answer", () => {
  it("is not settled while one read is pending", () => {
    expect(
      stackReadsSettled([
        { photoIds: [id(1)], read: { jobId: job(1), status: "ready" } },
        { photoIds: [id(3)], read: { jobId: job(2), status: "pending" } },
      ]),
    ).toBe(false);
  });

  it("is settled once every read is ready, failed or noop; earlier shirts carry none", () => {
    expect(
      stackReadsSettled([
        { photoIds: [id(1)], read: { jobId: job(1), status: "ready" } },
        { photoIds: [id(2)], read: { jobId: job(2), status: "failed" } },
        { photoIds: [id(3)], read: { jobId: job(3), status: "noop" } },
        { photoIds: [id(4)] },
      ]),
    ).toBe(true);
  });
});

describe("serverReadWaits / serverReadJob: the stage reads no stack the server reads", () => {
  const reads = new Map([
    ["A", { jobId: job(1), status: "ready" as const }],
    ["B", { jobId: job(2), status: "pending" as const }],
  ]);

  it("waits for the server while its reads are open and the stack has no answer yet", () => {
    expect(serverReadWaits("A", { reads, readsOpen: true })).toBe(false);
    expect(serverReadWaits("B", { reads, readsOpen: true })).toBe(true);
    // A stack the server has not started on yet (still growing) waits too.
    expect(serverReadWaits("C", { reads, readsOpen: true })).toBe(true);
  });

  it("waits for nothing once the server's reads are over: what is left the app reads itself", () => {
    expect(serverReadWaits("B", { reads, readsOpen: false })).toBe(false);
    expect(serverReadWaits("C", { reads, readsOpen: false })).toBe(false);
  });

  it("hands over the server's job once its read has an answer", () => {
    expect(serverReadJob("A", reads)).toBe(job(1));
    expect(serverReadJob("B", reads)).toBeNull();
    expect(serverReadJob("C", reads)).toBeNull();
    expect(serverReadJob("D", new Map([["D", { jobId: job(4), status: "failed" as const }]]))).toBe(
      job(4),
    );
  });
});

describe("runIdentityRead with the server's job", () => {
  it("builds and starts nothing, and lands the suggestions of the job the server read", async () => {
    const ready: VisionJobResponse = {
      jobId: job(1),
      status: "ready",
      suggestions: { clubLabel: "FC Barcelona", type: "home" },
    };
    const buildRequest = vi.fn();
    const startJob = vi.fn();
    const fetchJob = vi.fn(async (_jobId: string) => ready);
    const applyReady = vi.fn(async () => undefined);

    await runIdentityRead({
      draftId: "A",
      serverJobId: job(1),
      buildRequest,
      startJob,
      fetchJob,
      onJobStarted: vi.fn(),
      applyReady,
      settleIdle: vi.fn(),
      log: { info: vi.fn(), error: vi.fn() },
    });

    expect(buildRequest).not.toHaveBeenCalled();
    expect(startJob).not.toHaveBeenCalled();
    expect(fetchJob).toHaveBeenCalledWith(job(1));
    expect(applyReady).toHaveBeenCalledWith(ready);
  });
});

describe("readsQuietMs: the app waits for the server's reads as long as they move", () => {
  const stack = (n: number, status: "pending" | "ready" | "failed") => ({
    photoIds: [id(n)],
    read: { jobId: job(n), status },
  });

  it("counts on-screen time while no new read gets an answer", () => {
    const wait = { answered: 1, quietMs: 4_000 };
    expect(readsQuietMs(wait, [stack(1, "ready"), stack(2, "pending")], 2_000)).toEqual({
      answered: 1,
      quietMs: 6_000,
    });
  });

  it("starts the count again each time the server answers one more read", () => {
    const wait = { answered: 1, quietMs: 28_000 };
    const groups = [stack(1, "ready"), stack(2, "failed"), stack(3, "pending")];
    expect(readsQuietMs(wait, groups, 2_000)).toEqual({ answered: 2, quietMs: 0 });
  });
});
