import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, type Db, resetDatabase, user, visionLog } from "@kit/db";
import { Logger } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { vi } from "vitest";
import {
  createMemoryObjectStore,
  type ObjectStoreAdapter,
} from "../../dist/collection/object-store.js";
import type { PushEvent } from "../../dist/notify/push/push-event.js";
import { PushGate } from "../../dist/notify/push/push-gate.service.js";
import { SortingNoticeService } from "../../dist/notify/push/sorting-notice.service.js";
import type {
  VisionAdapter,
  VisionGroupingInferenceResult,
  VisionGroupingOptions,
  VisionGroupingPhotoInput,
  VisionInferenceResult,
} from "../../dist/vision/vision.adapter.js";
import { VisionService } from "../../dist/vision/vision.service.js";
import type { VisionClock } from "../../dist/vision/vision-job-queue.js";
import {
  type VisionQueueOptions,
  VisionQueueService,
} from "../../dist/vision/vision-queue.service.js";

export const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/db/migrations",
);

// `tests/setup.ts` points this at the worker's own, resettable test database.
export const DATABASE_URL = process.env.API_TEST_DATABASE_URL ?? "";

export const COLLECTOR_ID = "8d2f9b5a-4e63-4c2b-8a0a-8c3b4d5e6f70";

/** A clock the test moves: backoff, pauses, leases and the sweeper read it, never a real sleep. */
export class ManualClock implements VisionClock {
  constructor(private at = Date.now()) {}

  now(): Date {
    return new Date(this.at);
  }

  advance(ms: number): void {
    this.at += ms;
  }
}

/** A promise that never settles: a provider call the stopped process never saw answered. */
export const never = <T>() => new Promise<T>(() => undefined);

/** A short, real wait: long enough for a polling worker to have claimed a job it could claim. */
export const breathe = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A fake model that groups new photos two by two and reads every stack as a home shirt. It counts
 * the provider calls that run at the same time, and lets a test script each call.
 */
export class FakeVision implements VisionAdapter {
  reads = 0;
  groupings = 0;
  active = 0;
  maxActive = 0;

  constructor(
    private readonly script: {
      read?: (read: number) => Promise<void> | void;
      grouping?: (call: number) => Promise<void> | void;
      /** How long a call takes, in real milliseconds, so calls overlap. */
      callMs?: number;
    } = {},
  ) {}

  private async call<T>(run: () => Promise<T>): Promise<T> {
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    try {
      if (this.script.callMs) {
        await breathe(this.script.callMs);
      }
      return await run();
    } finally {
      this.active -= 1;
    }
  }

  async infer(): Promise<VisionInferenceResult | null> {
    this.reads += 1;
    const read = this.reads;
    return this.call(async () => {
      await this.script.read?.(read);
      return { type: "home", confidences: { overall: 90, kitType: 90 } };
    });
  }

  async inferGrouping(
    photos: VisionGroupingPhotoInput[],
    options?: VisionGroupingOptions,
  ): Promise<VisionGroupingInferenceResult | null> {
    this.groupings += 1;
    const call = this.groupings;
    return this.call(async () => {
      await this.script.grouping?.(call);
      const prior = options?.priorGroups ?? [];
      const known = new Set(prior.flatMap((group) => group.photoIds));
      const fresh = photos.map((photo) => photo.photoId).filter((id) => !known.has(id));
      const groups = prior.map((group) => ({ photoIds: group.photoIds, confidence: 90 }));
      for (let index = 0; index < fresh.length; index += 2) {
        groups.push({ photoIds: fresh.slice(index, index + 2), confidence: 90 });
      }
      return { groups };
    });
  }
}

export function openTestDb(): { db: Db; close: () => Promise<void> } {
  const created = createDb(DATABASE_URL);
  return { db: created.db, close: () => created.pool.end() };
}

/** An empty database with one Collector, and quiet logs. */
export async function freshDatabase(db: Db): Promise<void> {
  await resetDatabase(DATABASE_URL, migrationsFolder);
  await db
    .insert(user)
    .values({ id: COLLECTOR_ID, email: "queue@example.com", handle: "queue", passwordHash: "x" });
  process.env.SORTING_NOTICE_DELAY_MS = "5";
  vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
}

/**
 * One API process: a Vision service and its queue worker. Processes built on the same database,
 * photo store and clock see the same queue, as two API containers see Postgres and R2.
 */
export function apiProcess(
  db: Db,
  adapter: VisionAdapter,
  shared: { store: ObjectStoreAdapter; clock: ManualClock },
  options: VisionQueueOptions = {},
) {
  const send = vi.fn(async (_event: PushEvent) => undefined);
  // The notice only ever calls `send` on the gate.
  const gate: PushGate = Object.assign(Object.create(PushGate.prototype), { send });
  const notice = new SortingNoticeService(db, gate);
  const vision = new VisionService(db, adapter, notice, shared.store, shared.clock);
  const queue = new VisionQueueService(vision, db, {
    clock: shared.clock,
    pollMs: 2,
    random: () => 0.5,
    ...options,
  });
  return { vision, queue, send };
}

export function sharedInfra() {
  return { store: createMemoryObjectStore(), clock: new ManualClock() };
}

/** A grouping job fed `count` photos in batches of 20, then finished, each step queued. */
export async function feedPhotos(
  api: ReturnType<typeof apiProcess>,
  count: number,
): Promise<string> {
  const { vision, queue } = api;
  const jobId = await vision.openGroupingFeed(COLLECTOR_ID, { sessionId: randomUUID() });
  const upload = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  for (let start = 0; start < count; start += 20) {
    const batch = Array.from({ length: Math.min(20, count - start) }, () => ({
      photoId: randomUUID(),
      bytes: upload,
    }));
    await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, batch);
    await queue.enqueue({ jobId, userId: COLLECTOR_ID, kind: "grouping", groupingFeed: true });
  }
  await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
  await queue.enqueue({ jobId, userId: COLLECTOR_ID, kind: "grouping", groupingFeed: true });
  return jobId;
}

export async function queueRow(db: Db, jobId: string) {
  const [row] = await db
    .select({
      status: visionLog.status,
      attempts: visionLog.attempts,
      nextRunAt: visionLog.nextRunAt,
      lockedUntil: visionLog.lockedUntil,
      lastError: visionLog.lastError,
    })
    .from(visionLog)
    .where(eq(visionLog.id, jobId));
  if (!row) {
    throw new Error(`no vision_log row ${jobId}`);
  }
  return row;
}

export async function statuses(db: Db) {
  return db
    .select({ id: visionLog.id, kind: visionLog.kind, status: visionLog.status })
    .from(visionLog);
}
