import { type Db, visionLog } from "@kit/db";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiProcess,
  breathe,
  COLLECTOR_ID,
  FakeVision,
  freshDatabase,
  openTestDb,
  queueRow,
  sharedInfra,
} from "./vision-queue-harness.js";

const STALE_AFTER_MS = 30 * 60_000;
const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

describe("the Vision sweeper", () => {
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

  function start() {
    const shared = sharedInfra();
    const api = apiProcess(db, new FakeVision(), shared, { staleAfterMs: STALE_AFTER_MS });
    stops.push(() => api.queue.stop());
    return { api, clock: shared.clock };
  }

  /** Says when the row last moved. */
  async function lastTouched(jobId: string, at: Date) {
    await db.update(visionLog).set({ updatedAt: at }).where(eq(visionLog.id, jobId));
  }

  it("closes a job still pending past its limit as failed, and leaves a younger one", async () => {
    const { api, clock } = start();
    // A job whose work never reached the queue: the process stopped between the two writes,
    // or the job was queued in Redis before this queue existed.
    const ghost = await api.vision.createJob(COLLECTOR_ID);
    const young = await api.vision.createJob(COLLECTOR_ID);
    const now = clock.now().getTime();
    await lastTouched(ghost, new Date(now - STALE_AFTER_MS - 1));
    await lastTouched(young, new Date(now - STALE_AFTER_MS + 60_000));
    api.queue.start();

    await vi.waitFor(async () => {
      expect((await queueRow(db, ghost)).status).toBe("failed");
    });
    expect(await queueRow(db, ghost)).toMatchObject({ lastError: "stale", lockedUntil: null });
    await breathe();
    expect((await queueRow(db, young)).status).toBe("pending");
  });

  it("closes a grouping fed in batches that was never finished, and the reads it started", async () => {
    const { api, clock } = start();
    const jobId = await api.vision.openGroupingFeed(COLLECTOR_ID, {});
    // Twenty photos fill one chunk: it is grouped and its stacks are read, but the app never
    // says it has sent its last photo.
    const photos = Array.from({ length: 20 }, (_, index) => ({
      photoId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      bytes: PHOTO,
    }));
    await api.vision.appendGroupingPhotos(COLLECTOR_ID, jobId, photos);
    await api.queue.enqueue({ jobId, userId: COLLECTOR_ID, kind: "grouping", groupingFeed: true });
    api.queue.start();
    await vi.waitFor(async () => {
      const reads = await db
        .select({ status: visionLog.status })
        .from(visionLog)
        .where(eq(visionLog.kind, "identity"));
      expect(reads.length).toBeGreaterThan(0);
      expect(reads.every((read) => read.status === "ready")).toBe(true);
    });
    expect((await queueRow(db, jobId)).status).toBe("pending");

    clock.advance(STALE_AFTER_MS + 60_000);
    await vi.waitFor(async () => {
      expect((await queueRow(db, jobId)).status).toBe("failed");
    });
    expect((await queueRow(db, jobId)).lastError).toBe("stale");
    const job = await api.vision.getJob(COLLECTOR_ID, jobId);
    expect(job?.status).toBe("failed");
  });
});
