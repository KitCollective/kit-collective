import { type Db, visionLog } from "@kit/db";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  VisionAdapter,
  VisionGroupingInferenceResult,
  VisionGroupingOptions,
  VisionGroupingPhotoInput,
  VisionInferenceResult,
} from "../dist/vision/vision.adapter.js";
import type { VisionService } from "../dist/vision/vision.service.js";
import { VISION_READ_ATTEMPTS, VisionTransientError } from "../dist/vision/vision-read-retry.js";
import {
  apiProcess,
  COLLECTOR_ID,
  feedPhotos,
  freshDatabase,
  openTestDb,
  sharedInfra,
} from "./vision/vision-queue-harness.js";

/** Long enough for the unseen wait and the send to have happened if they were going to. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

type ReadAnswer = "home" | "transient" | "broken" | "no-match";

/**
 * Groups new photos two by two. Each read (counted from 1) answers as `answer` says: a home shirt,
 * a failure that may pass (the provider is down), a failure that will not, or no match.
 */
class ScriptedVision implements VisionAdapter {
  reads = 0;

  constructor(private readonly answer: (read: number) => ReadAnswer = () => "home") {}

  async infer(): Promise<VisionInferenceResult | null> {
    this.reads += 1;
    const answer = this.answer(this.reads);
    if (answer === "transient") {
      throw new VisionTransientError("HTTP 503", { status: 503 });
    }
    if (answer === "broken") {
      throw new Error("read failed");
    }
    if (answer === "no-match") {
      return null;
    }
    return { type: "home", confidences: { overall: 90, kitType: 90 } };
  }

  async inferGrouping(
    photos: VisionGroupingPhotoInput[],
    options?: VisionGroupingOptions,
  ): Promise<VisionGroupingInferenceResult | null> {
    const prior = options?.priorGroups ?? [];
    const known = new Set(prior.flatMap((group) => group.photoIds));
    const fresh = photos.map((photo) => photo.photoId).filter((id) => !known.has(id));
    const groups = prior.map((group) => ({ photoIds: group.photoIds, confidence: 90 }));
    for (let index = 0; index < fresh.length; index += 2) {
      groups.push({ photoIds: fresh.slice(index, index + 2), confidence: 90 });
    }
    return { groups };
  }
}

describe("retrying a stack read that failed for a reason that may pass", () => {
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

  /** A Vision service and its queue; the queue runs once the stacks are in. */
  function service(adapter: ScriptedVision) {
    const shared = sharedInfra();
    const api = apiProcess(db, adapter, shared);
    stops.push(() => api.queue.stop());
    return { ...api, adapter, clock: shared.clock };
  }

  /** Four photos in two stacks, all sent and grouped: both stacks are queued for a read. */
  async function twoStacks(api: ReturnType<typeof service>) {
    const jobId = await feedPhotos(api, 4);
    api.queue.start();
    return jobId;
  }

  async function readStatuses(vision: VisionService, jobId: string) {
    const job = await vision.getJob(COLLECTOR_ID, jobId);
    return (job?.grouping?.groups ?? []).map((group) => group.read?.status);
  }

  async function identityRows() {
    return db
      .select({ status: visionLog.status, nextRunAt: visionLog.nextRunAt })
      .from(visionLog)
      .where(eq(visionLog.kind, "identity"));
  }

  /** Waits on the reads' rows: polling the job as the app does would count as seeing them. */
  async function untilSettled() {
    await vi.waitFor(
      async () => {
        const reads = await identityRows();
        expect(reads.length).toBeGreaterThan(0);
        expect(reads.map((read) => read.status)).not.toContain("pending");
      },
      { timeout: 5_000, interval: 20 },
    );
    await settle();
  }

  /** Lets every retry that waits come due, until the reads have settled. */
  async function untilSettledWithRetries(api: ReturnType<typeof service>) {
    await vi.waitFor(
      async () => {
        const reads = await identityRows();
        const waiting = reads.flatMap((read) => (read.nextRunAt ? [read.nextRunAt.getTime()] : []));
        if (waiting.length > 0) {
          api.clock.advance(Math.max(0, Math.max(...waiting) - api.clock.now().getTime()));
        }
        expect(reads.length).toBeGreaterThan(0);
        expect(reads.map((read) => read.status)).not.toContain("pending");
      },
      { timeout: 10_000, interval: 20 },
    );
    await settle();
  }

  it("tries a read again when the provider failed for now, and it lands ready", async () => {
    const api = service(new ScriptedVision((read) => (read === 1 ? "transient" : "home")));
    const jobId = await twoStacks(api);

    // The adapter counts a read when it starts, before its row says ready, so wait on the rows.
    await vi.waitFor(
      async () => {
        const reads = await identityRows();
        expect(reads.map((read) => read.status).sort()).toEqual(["pending", "ready"]);
        expect(reads.some((read) => read.nextRunAt)).toBe(true);
      },
      { timeout: 2_000, interval: 20 },
    );
    // While the retry waits, the stack shows pending and the Collector is told nothing.
    expect(api.adapter.reads).toBe(2);
    expect((await readStatuses(api.vision, jobId)).sort()).toEqual(["pending", "ready"]);
    await settle();
    expect(api.send).not.toHaveBeenCalled();

    await untilSettledWithRetries(api);
    expect(api.adapter.reads).toBe(3);
    expect(await readStatuses(api.vision, jobId)).toEqual(["ready", "ready"]);
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "jerseys-ready", count: 2 }),
    );
  });

  it("ends a read failed at once when it failed for a reason that will not pass", async () => {
    const api = service(new ScriptedVision((read) => (read === 1 ? "broken" : "home")));
    const jobId = await twoStacks(api);

    await untilSettled();
    expect(api.adapter.reads).toBe(2);
    expect((await readStatuses(api.vision, jobId)).sort()).toEqual(["failed", "ready"]);
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "jerseys-ready", count: 1 }),
    );
  });

  it("does not ask again when the model answered with no match", async () => {
    const api = service(new ScriptedVision((read) => (read === 1 ? "no-match" : "home")));
    const jobId = await twoStacks(api);

    await untilSettled();
    expect(api.adapter.reads).toBe(2);
    expect((await readStatuses(api.vision, jobId)).sort()).toEqual(["noop", "ready"]);
  });

  it("ends a read failed after its last try, and still tells the Collector once", async () => {
    // One stack's read fails every time. The other stack's read is the second call: both
    // start together, and the first retry waits for the backoff.
    const api = service(new ScriptedVision((read) => (read === 2 ? "home" : "transient")));
    const jobId = await twoStacks(api);

    await untilSettledWithRetries(api);
    expect(api.adapter.reads).toBe(VISION_READ_ATTEMPTS + 1);
    expect((await readStatuses(api.vision, jobId)).sort()).toEqual(["failed", "ready"]);
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "jerseys-ready", count: 1 }),
    );
  });
});
