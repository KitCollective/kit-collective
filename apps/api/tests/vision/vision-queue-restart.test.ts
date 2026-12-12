import type { Db } from "@kit/db";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiProcess,
  COLLECTOR_ID,
  FakeVision,
  feedPhotos,
  freshDatabase,
  never,
  openTestDb,
  sharedInfra,
  statuses,
} from "./vision-queue-harness.js";

const LEASE_MS = 60_000;

describe("Vision jobs when the API stops in the middle of a run", () => {
  let db: Db;
  let close: () => Promise<void>;
  const stops: Array<() => Promise<void>> = [];

  beforeAll(() => {
    ({ db, close } = openTestDb());
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await freshDatabase(db);
  });

  afterEach(async () => {
    for (const stop of stops.splice(0)) {
      await stop();
    }
    vi.restoreAllMocks();
  });

  it("loses no read of a 100-photo run: after the restart every stack ends ready or failed", async () => {
    const shared = sharedInfra();
    // The first process groups the first chunk, then dies with the second grouping call and
    // every stack read it started still waiting on the provider.
    const dying = new FakeVision({
      grouping: (call) => (call >= 2 ? never() : undefined),
      read: () => never(),
    });
    const first = apiProcess(db, dying, shared, { concurrency: 4, leaseMs: LEASE_MS });
    const jobId = await feedPhotos(first, 100);
    first.queue.start();
    await vi.waitFor(
      () => {
        expect(dying.groupings).toBe(2);
        expect(dying.reads).toBe(3);
      },
      { timeout: 10_000, interval: 10 },
    );
    // Killed: nothing it holds is handed back, its leases have to run out.
    await first.queue.stop({ drain: false });
    expect((await statuses(db)).filter((row) => row.status === "pending").length).toBeGreaterThan(
      1,
    );

    shared.clock.advance(LEASE_MS + 1);
    const steady = new FakeVision();
    const second = apiProcess(db, steady, shared, { concurrency: 4, leaseMs: LEASE_MS });
    stops.push(() => second.queue.stop());
    second.queue.start();

    await vi.waitFor(
      async () => {
        const rows = await statuses(db);
        expect(rows.filter((row) => row.status === "pending")).toEqual([]);
      },
      { timeout: 30_000, interval: 25 },
    );
    const rows = await statuses(db);
    const grouping = rows.find((row) => row.id === jobId);
    const reads = rows.filter((row) => row.kind === "identity");
    expect(grouping?.status).toBe("ready");
    // 100 photos two by two: 50 stacks, each read once.
    expect(reads).toHaveLength(50);
    for (const read of reads) {
      expect(["ready", "failed"]).toContain(read.status);
    }
    const job = await second.vision.getJob(COLLECTOR_ID, jobId);
    expect(job?.grouping?.groups).toHaveLength(50);
    expect(job?.grouping?.groups.every((group) => group.read?.status === "ready")).toBe(true);
  });
});
