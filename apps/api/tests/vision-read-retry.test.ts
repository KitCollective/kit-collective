import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, type Db, resetDatabase, user, visionLog } from "@kit/db";
import { Logger } from "@nestjs/common";
import { Job, Queue } from "bullmq";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryObjectStore } from "../dist/collection/object-store.js";
import type { PushEvent } from "../dist/notify/push/push-event.js";
import { PushGate } from "../dist/notify/push/push-gate.service.js";
import { SortingNoticeService } from "../dist/notify/push/sorting-notice.service.js";
import type {
  VisionAdapter,
  VisionGroupingInferenceResult,
  VisionGroupingOptions,
  VisionGroupingPhotoInput,
  VisionInferenceResult,
} from "../dist/vision/vision.adapter.js";
import { VisionProcessor } from "../dist/vision/vision.processor.js";
import { type VisionJobPayload, VisionService } from "../dist/vision/vision.service.js";
import { VisionQueueService } from "../dist/vision/vision-queue.service.js";
import { VISION_READ_ATTEMPTS, VisionTransientError } from "../dist/vision/vision-read-retry.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

// `tests/setup.ts` refuses anything but a local, resettable test database.
const DATABASE_URL = process.env.API_TEST_DATABASE_URL ?? "";

const COLLECTOR_ID = "8d2f9b5a-4e63-4c2b-8a0a-8c3b4d5e6f70";
const NOTICE_DELAY_MS = 20;
/** Long enough for the unseen wait and the send to have happened if they were going to. */
const settle = () => new Promise((resolve) => setTimeout(resolve, NOTICE_DELAY_MS * 5));

type ReadAnswer = "home" | "transient" | "broken" | "no-match";

/**
 * Groups new photos two by two. Each read (counted from 1) answers as `answer` says: a home shirt,
 * a failure that may pass (the provider out of credit), a failure that will not, or no match.
 */
class ScriptedVision implements VisionAdapter {
  reads = 0;

  constructor(private readonly answer: (read: number) => ReadAnswer = () => "home") {}

  async infer(): Promise<VisionInferenceResult | null> {
    this.reads += 1;
    const answer = this.answer(this.reads);
    if (answer === "transient") {
      throw new VisionTransientError("HTTP 402");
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
  const originalEnv = { ...process.env };
  let db: Db;
  let close: () => Promise<void>;
  const upload = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

  beforeAll(async () => {
    const created = createDb(DATABASE_URL);
    db = created.db;
    close = () => created.pool.end();
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    await db
      .insert(user)
      .values({ id: COLLECTOR_ID, email: "retry@example.com", handle: "retry", passwordHash: "x" });
    process.env.SORTING_NOTICE_DELAY_MS = String(NOTICE_DELAY_MS);
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  /** A Vision service with no queue: its stack reads run in this process, retries included. */
  function service(adapter: ScriptedVision, readBackoffMs = 5) {
    const send = vi.fn(async (_event: PushEvent) => undefined);
    // The notice only ever calls `send` on the gate.
    const gate: PushGate = Object.assign(Object.create(PushGate.prototype), { send });
    const notice = new SortingNoticeService(db, gate);
    const vision = new VisionService(db, adapter, notice, createMemoryObjectStore(), readBackoffMs);
    return { vision, send, adapter };
  }

  const step = (vision: VisionService, jobId: string) =>
    vision.processJob({ jobId, userId: COLLECTOR_ID, kind: "grouping", groupingFeed: true });

  /** Four photos in two stacks, all sent: both stacks are read once the step has run. */
  async function twoStacks(vision: VisionService) {
    const jobId = await vision.openGroupingFeed(COLLECTOR_ID, { sessionId: randomUUID() });
    const input = Array.from({ length: 4 }, () => ({ photoId: randomUUID(), bytes: upload }));
    await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input);
    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
    await step(vision, jobId);
    return jobId;
  }

  async function readStatuses(vision: VisionService, jobId: string) {
    const job = await vision.getJob(COLLECTOR_ID, jobId);
    return (job?.grouping?.groups ?? []).map((group) => group.read?.status);
  }

  /** Waits on the reads' rows: polling the job as the app does would count as seeing them. */
  async function untilSettled() {
    await vi.waitFor(
      async () => {
        const reads = await db
          .select({ status: visionLog.status })
          .from(visionLog)
          .where(eq(visionLog.kind, "identity"));
        expect(reads.length).toBeGreaterThan(0);
        expect(reads.map((read) => read.status)).not.toContain("pending");
      },
      { timeout: 5_000, interval: 20 },
    );
    await settle();
  }

  it("tries a read again when the provider refused it for now, and it lands ready", async () => {
    const { vision, send, adapter } = service(
      new ScriptedVision((read) => (read === 1 ? "transient" : "home")),
      // Long enough to look at the job while the retry waits.
      1_000,
    );
    const jobId = await twoStacks(vision);

    // The adapter counts a read when it starts, before its row says ready, so wait on the rows.
    await vi.waitFor(
      async () => {
        const reads = await db
          .select({ status: visionLog.status })
          .from(visionLog)
          .where(eq(visionLog.kind, "identity"));
        expect(reads.map((read) => read.status).sort()).toEqual(["pending", "ready"]);
      },
      { timeout: 2_000, interval: 20 },
    );
    // While the retry waits, the stack shows pending and the Collector is told nothing.
    expect(adapter.reads).toBe(2);
    expect((await readStatuses(vision, jobId)).sort()).toEqual(["pending", "ready"]);
    await settle();
    expect(send).not.toHaveBeenCalled();

    await untilSettled();
    expect(adapter.reads).toBe(3);
    expect(await readStatuses(vision, jobId)).toEqual(["ready", "ready"]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ kind: "jerseys-ready", count: 2 }));
  });

  it("ends a read failed at once when it failed for a reason that will not pass", async () => {
    const { vision, send, adapter } = service(
      new ScriptedVision((read) => (read === 1 ? "broken" : "home")),
    );
    const jobId = await twoStacks(vision);

    await untilSettled();
    expect(adapter.reads).toBe(2);
    expect((await readStatuses(vision, jobId)).sort()).toEqual(["failed", "ready"]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ kind: "jerseys-ready", count: 1 }));
  });

  it("does not ask again when the model answered with no match", async () => {
    const { vision, adapter } = service(
      new ScriptedVision((read) => (read === 1 ? "no-match" : "home")),
    );
    const jobId = await twoStacks(vision);

    await untilSettled();
    expect(adapter.reads).toBe(2);
    expect((await readStatuses(vision, jobId)).sort()).toEqual(["noop", "ready"]);
  });

  it("ends a read failed after its last try, and still tells the Collector once", async () => {
    const { vision, send, adapter } = service(
      // One stack's read fails every time. The other stack's read is the second call: both
      // start together, and the first retry waits for the backoff.
      new ScriptedVision((read) => (read === 2 ? "home" : "transient")),
      100,
    );
    const jobId = await twoStacks(vision);

    await untilSettled();
    expect(adapter.reads).toBe(VISION_READ_ATTEMPTS + 1);
    expect((await readStatuses(vision, jobId)).sort()).toEqual(["failed", "ready"]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ kind: "jerseys-ready", count: 1 }));
  });

  describe("on the BullMQ queue", () => {
    /** The queue keeps what it was given; the test plays the worker through the processor. */
    function queued(adapter: ScriptedVision) {
      const { vision, send } = service(adapter);
      const added: Array<{ payload: VisionJobPayload; attempts: number }> = [];
      const add = vi.fn(async (_name: string, payload: VisionJobPayload, opts: Job["opts"]) => {
        added.push({ payload, attempts: opts.attempts ?? 1 });
        return undefined;
      });
      // The queue service only ever calls `add` on the queue.
      const queue: Queue<VisionJobPayload> = Object.assign(Object.create(Queue.prototype), { add });
      const queueService = new VisionQueueService(vision, queue);
      const processor = new VisionProcessor(vision);
      /** One try of a job, as BullMQ's worker runs it after `attemptsMade` failed tries. */
      const run = (entry: (typeof added)[number], attemptsMade: number) => {
        // The processor reads only the payload, the failed tries and the tries it was given.
        const job: Job<VisionJobPayload> = Object.assign(Object.create(Job.prototype), {
          data: entry.payload,
          attemptsMade,
          opts: { attempts: entry.attempts },
        });
        return processor.process(job);
      };
      return { vision, send, add, added, run, queueService };
    }

    it("gives stack reads retries with exponential backoff, and other jobs one try", async () => {
      const { vision, add, added, queueService } = queued(new ScriptedVision());
      await twoStacks(vision);

      expect(added.map((entry) => entry.attempts)).toEqual([
        VISION_READ_ATTEMPTS,
        VISION_READ_ATTEMPTS,
      ]);
      expect(add.mock.calls[0]?.[2]).toMatchObject({
        attempts: VISION_READ_ATTEMPTS,
        backoff: { type: "exponential" },
      });

      // A jersey's own read, from Save, is not a stack read.
      queueService.enqueue({ jobId: randomUUID(), userId: COLLECTOR_ID, kind: "identity" });
      expect(add.mock.calls.at(-1)?.[2]).toMatchObject({ attempts: 1 });
    });

    it("hands a failure that may pass to BullMQ, keeps the read pending, and lands it next try", async () => {
      const { vision, send, added, run } = queued(
        new ScriptedVision((read) => (read === 1 ? "transient" : "home")),
      );
      const jobId = await twoStacks(vision);
      const [first, second] = added;
      if (!first || !second) {
        throw new Error("two stack reads were not queued");
      }

      await expect(run(first, 0)).rejects.toBeInstanceOf(VisionTransientError);
      await run(second, 0);
      await settle();
      expect((await readStatuses(vision, jobId)).sort()).toEqual(["pending", "ready"]);
      expect(send).not.toHaveBeenCalled();

      await run(first, 1);
      await settle();
      expect(await readStatuses(vision, jobId)).toEqual(["ready", "ready"]);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "jerseys-ready", count: 2 }),
      );
    });

    it("ends the read failed on its last try instead of throwing", async () => {
      const { vision, send, added, run } = queued(
        new ScriptedVision((read) => (read === 2 ? "home" : "transient")),
      );
      const jobId = await twoStacks(vision);
      const [first, second] = added;
      if (!first || !second) {
        throw new Error("two stack reads were not queued");
      }

      await expect(run(first, 0)).rejects.toBeInstanceOf(VisionTransientError);
      await run(second, 0);
      for (let attemptsMade = 1; attemptsMade < VISION_READ_ATTEMPTS - 1; attemptsMade += 1) {
        await expect(run(first, attemptsMade)).rejects.toBeInstanceOf(VisionTransientError);
      }
      await run(first, VISION_READ_ATTEMPTS - 1);
      await settle();

      expect((await readStatuses(vision, jobId)).sort()).toEqual(["failed", "ready"]);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "jerseys-ready", count: 1 }),
      );
    });
  });
});
