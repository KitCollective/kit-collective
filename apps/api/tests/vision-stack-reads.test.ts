import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pushDataSchema, VISION_GROUPING_CHUNK_SIZE } from "@kit/api-contract";
import { createDb, type Db, resetDatabase, user } from "@kit/db";
import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryObjectStore } from "../dist/collection/object-store.js";
import type { PushEvent } from "../dist/notify/push/push-event.js";
import { PushGate } from "../dist/notify/push/push-gate.service.js";
import { PUSH_RULES } from "../dist/notify/push/push-rules.js";
import { SortingNoticeService } from "../dist/notify/push/sorting-notice.service.js";
import type {
  VisionAdapter,
  VisionGroupingInferenceResult,
  VisionGroupingOptions,
  VisionGroupingPhotoInput,
  VisionIdentityPhotoInput,
  VisionInferenceResult,
} from "../dist/vision/vision.adapter.js";
import { type VisionJobPayload, VisionService } from "../dist/vision/vision.service.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

// `tests/setup.ts` refuses anything but a local, resettable test database.
const DATABASE_URL = process.env.API_TEST_DATABASE_URL ?? "";

const COLLECTOR_ID = "6c1e8a4f-3d52-4b1a-9f9f-7b2a3c4d5e6f";
const NOTICE_DELAY_MS = 20;
/** Long enough for the unseen wait and the send to have happened if they were going to. */
const settle = () => new Promise((resolve) => setTimeout(resolve, NOTICE_DELAY_MS * 5));

/**
 * Groups new photos two by two and keeps shirts it is told about whole. A read answers with a
 * home shirt, unless `failRead` says this read (counted from 1) fails.
 */
class PairingVision implements VisionAdapter {
  reads = 0;
  readPhotoCounts: number[] = [];

  constructor(private readonly failRead: (read: number) => boolean = () => false) {}

  async infer(photos: VisionIdentityPhotoInput[]): Promise<VisionInferenceResult | null> {
    this.reads += 1;
    this.readPhotoCounts.push(photos.length);
    if (this.failRead(this.reads)) {
      throw new Error("read failed");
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

describe("reading a batch-fed grouping job stack by stack", () => {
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
      .values({ id: COLLECTOR_ID, email: "r@example.com", handle: "r", passwordHash: "x" });
    process.env.SORTING_NOTICE_DELAY_MS = String(NOTICE_DELAY_MS);
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  function service(adapter: PairingVision = new PairingVision()) {
    const store = createMemoryObjectStore();
    const send = vi.fn(async (_event: PushEvent) => undefined);
    // The notice only ever calls `send` on the gate.
    const gate: PushGate = Object.assign(Object.create(PushGate.prototype), { send });
    const notice = new SortingNoticeService(db, gate);
    const vision = new VisionService(db, adapter, notice, store);
    /** What the queue was given besides grouping steps: the stack reads, run on `drain`. */
    const queued: VisionJobPayload[] = [];
    vision.useQueue((payload) => queued.push(payload));
    const drain = async (count = queued.length) => {
      for (const payload of queued.splice(0, count)) {
        await vision.processJob(payload);
      }
    };
    return { store, send, vision, queued, drain, adapter };
  }

  function photos(count: number) {
    return Array.from({ length: count }, () => ({ photoId: randomUUID(), bytes: upload }));
  }

  /** What the queue runs after an append or a finish. */
  const step = (vision: VisionService, jobId: string) =>
    vision.processJob({ jobId, userId: COLLECTOR_ID, kind: "grouping", groupingFeed: true });

  async function feed(vision: VisionService, input: ReturnType<typeof photos>, sessionId?: string) {
    const jobId = await vision.openGroupingFeed(COLLECTOR_ID, sessionId ? { sessionId } : {});
    for (let start = 0; start < input.length; start += 5) {
      await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input.slice(start, start + 5));
      await step(vision, jobId);
    }
    return jobId;
  }

  it("starts reading each stack as soon as it is grouped, while photos still arrive", async () => {
    const { vision, queued, drain, adapter } = service();
    const input = photos(VISION_GROUPING_CHUNK_SIZE);
    const jobId = await feed(vision, input);

    // Ten stacks of two; the last one may still grow with the next photos, so it waits.
    expect(queued).toHaveLength(9);
    const sofar = await vision.getJob(COLLECTOR_ID, jobId);
    expect(sofar?.status).toBe("pending");
    const groups = sofar?.grouping?.groups ?? [];
    expect(groups).toHaveLength(10);
    expect(groups.slice(0, 9).map((group) => group.read?.status)).toEqual(Array(9).fill("pending"));
    expect(groups[9]?.read).toBeUndefined();

    await drain();
    expect(adapter.readPhotoCounts).toEqual(Array(9).fill(2));
    const read = await vision.getJob(COLLECTOR_ID, jobId);
    expect(read?.grouping?.groups.slice(0, 9).map((group) => group.read?.status)).toEqual(
      Array(9).fill("ready"),
    );
    // The read of a stack is an identity job the app can open like any other.
    const first = await vision.getJob(COLLECTOR_ID, groups[0]?.read?.jobId ?? "");
    expect(first).toMatchObject({ kind: "identity", status: "ready" });
    expect(first?.suggestions?.type).toBe("home");

    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
    await step(vision, jobId);
    expect(queued).toHaveLength(1);
  });

  it("sends one push once every stack is read or failed, counting the read jerseys", async () => {
    const { vision, send, queued, drain, store } = service(new PairingVision((read) => read === 1));
    const sessionId = randomUUID();
    const input = photos(6);
    const jobId = await feed(vision, input, sessionId);
    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
    await step(vision, jobId);
    expect(queued).toHaveLength(3);

    await drain(2);
    await settle();
    expect(send).not.toHaveBeenCalled();
    // A stack still being read needs its photos.
    expect(await store.objectExists(`vision-grouping/${jobId}/${input[5]?.photoId}.jpg`)).toBe(
      true,
    );

    const last = queued[0];
    await drain();
    if (last) {
      // A read the queue runs twice must not tell the Collector twice.
      await vision.processJob(last);
    }
    await step(vision, jobId);
    await settle();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      kind: "jerseys-ready",
      recipientId: COLLECTOR_ID,
      sessionId,
      count: 2,
    });
    const done = await vision.getJob(COLLECTOR_ID, jobId);
    expect(done?.grouping?.groups.map((group) => group.read?.status).sort()).toEqual([
      "failed",
      "ready",
      "ready",
    ]);
    for (const photo of input) {
      expect(await store.objectExists(`vision-grouping/${jobId}/${photo.photoId}.jpg`)).toBe(false);
    }
  });

  it("says nothing when the app has already shown every stack read", async () => {
    const { vision, send, drain } = service();
    const sessionId = randomUUID();
    const jobId = await feed(vision, photos(4), sessionId);
    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
    await step(vision, jobId);

    // The open app polls the job while stacks are read: that alone does not count as seen.
    await vision.getJob(COLLECTOR_ID, jobId);
    await drain();
    await vision.getJob(COLLECTOR_ID, jobId);
    await settle();

    expect(send).not.toHaveBeenCalled();
  });

  it("sends the push when the app saw the stacks only before the last read", async () => {
    const { vision, send, drain } = service();
    const sessionId = randomUUID();
    const jobId = await feed(vision, photos(4), sessionId);
    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
    await step(vision, jobId);
    await vision.getJob(COLLECTOR_ID, jobId);
    await drain();
    await settle();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ kind: "jerseys-ready", count: 2 }));
  });

  it("keeps the old sorting push for a grouping sent whole, and reads nothing there", async () => {
    const { vision, send, queued } = service();
    const sessionId = randomUUID();
    const jobId = await vision.createJob(COLLECTOR_ID, { kind: "grouping", sessionId });
    await vision.processJob(
      await vision.storePhotos({
        jobId,
        userId: COLLECTOR_ID,
        kind: "grouping",
        sessionId,
        groupingPhotos: photos(4),
      }),
    );
    await settle();

    expect(queued).toHaveLength(0);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      kind: "sorting-done",
      recipientId: COLLECTOR_ID,
      sessionId,
    });
    const job = await vision.getJob(COLLECTOR_ID, jobId);
    expect(job?.grouping?.groups.every((group) => group.read === undefined)).toBe(true);
  });
});

describe("the jerseys-ready push", () => {
  it("says the jerseys are ready without a number and opens the capture session", () => {
    const sessionId = randomUUID();
    const content = PUSH_RULES["jerseys-ready"].compose({
      kind: "jerseys-ready",
      recipientId: COLLECTOR_ID,
      sessionId,
      count: 7,
    });

    expect(content).toEqual({
      title: "Dine trøjer er klar",
      // The server cannot know which read jerseys are savable, so it names no number (Nicklas 2026-12-05).
      body: "Hæng dem op",
      data: { type: "jerseys-ready", sessionId },
    });
    expect(pushDataSchema.parse(content.data)).toEqual(content.data);
    expect(
      PUSH_RULES["jerseys-ready"].dedupeKey({
        kind: "jerseys-ready",
        recipientId: COLLECTOR_ID,
        sessionId,
        count: 3,
      }),
    ).toBe(`jerseys-ready:${sessionId}`);
  });
});
