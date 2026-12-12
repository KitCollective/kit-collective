import type { Db } from "@kit/db";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiProcess,
  COLLECTOR_ID,
  FakeVision,
  feedPhotos,
  freshDatabase,
  openTestDb,
  sharedInfra,
  statuses,
} from "./vision-queue-harness.js";

const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

describe("the Vision worker pool", () => {
  let db: Db;
  let close: () => Promise<void>;
  const originalEnv = { ...process.env };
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
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  /** Ten identity reads sent inline and a 40-photo grouping fed in batches, on one pool. */
  async function busyRun(options: { concurrency?: number }) {
    const adapter = new FakeVision({ callMs: 15 });
    const api = apiProcess(db, adapter, sharedInfra(), options);
    stops.push(() => api.queue.stop());
    for (let index = 0; index < 10; index += 1) {
      const jobId = await api.vision.createJob(COLLECTOR_ID);
      await api.queue.enqueue({
        jobId,
        userId: COLLECTOR_ID,
        kind: "identity",
        identityPhotos: [{ bytes: PHOTO }],
      });
    }
    await feedPhotos(api, 40);
    api.queue.start();
    await vi.waitFor(
      async () => {
        const rows = await statuses(db);
        expect(rows.filter((row) => row.status === "pending")).toEqual([]);
      },
      { timeout: 20_000, interval: 25 },
    );
    return adapter;
  }

  it("never runs more provider calls at once than its size, over identity, grouping and stack reads", async () => {
    const adapter = await busyRun({ concurrency: 3 });
    expect(adapter.reads).toBe(30);
    expect(adapter.groupings).toBeGreaterThan(0);
    expect(adapter.maxActive).toBe(3);
  });

  it("takes its size from VISION_WORKER_CONCURRENCY", async () => {
    process.env.VISION_WORKER_CONCURRENCY = "2";
    const adapter = await busyRun({});
    expect(adapter.maxActive).toBe(2);
  });

  it("runs four at once when VISION_WORKER_CONCURRENCY is not set", async () => {
    delete process.env.VISION_WORKER_CONCURRENCY;
    const adapter = await busyRun({});
    expect(adapter.maxActive).toBe(4);
  });
});
