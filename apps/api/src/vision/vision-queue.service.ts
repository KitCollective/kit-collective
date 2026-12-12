import type { Db } from "@kit/db";
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
  Optional,
} from "@nestjs/common";
import { DB } from "../db/db.module.js";
import { type VisionJobPayload, type VisionJobRequest, VisionService } from "./vision.service.js";
import {
  type ClaimedVisionJob,
  claimVisionJob,
  failureCode,
  failVisionJob,
  mayRetry,
  pausesClaiming,
  queueVisionJob,
  releaseVisionJob,
  retryDelayMs,
  retryVisionJob,
  sweepStaleVisionJobs,
  systemClock,
  VISION_LEASE_MS,
  VISION_PAUSE_MS,
  VISION_STALE_AFTER_MS,
  type VisionClock,
} from "./vision-job-queue.js";
import { VisionTransientError } from "./vision-read-retry.js";

/** How many Vision jobs one API process runs at once, unless VISION_WORKER_CONCURRENCY says. */
export const DEFAULT_VISION_WORKER_CONCURRENCY = 4;
const POLL_MS = 1_000;
const SWEEP_EVERY_MS = 60_000;
/** How long a stopping process waits for the jobs it runs; the rest are left to their lease. */
const DRAIN_MS = 10_000;

export function visionWorkerConcurrency(env: NodeJS.ProcessEnv): number {
  const raw = env.VISION_WORKER_CONCURRENCY?.trim();
  return raw && /^[1-9]\d*$/.test(raw) ? Number(raw) : DEFAULT_VISION_WORKER_CONCURRENCY;
}

export type VisionQueueOptions = {
  clock?: VisionClock;
  concurrency?: number;
  pollMs?: number;
  leaseMs?: number;
  pauseMs?: number;
  staleAfterMs?: number;
  random?: () => number;
};

export const VISION_QUEUE_OPTIONS = Symbol("VISION_QUEUE_OPTIONS");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

/** A queue row's payload as the job it runs, or null for a row this code did not write. */
export function parseVisionJobPayload(value: unknown): VisionJobPayload | null {
  if (!isRecord(value)) {
    return null;
  }
  const { jobId, userId, kind } = value;
  if (typeof jobId !== "string" || typeof userId !== "string") {
    return null;
  }
  if (kind !== "identity" && kind !== "grouping") {
    return null;
  }
  const payload: VisionJobPayload = { jobId, userId, kind };
  if (typeof value.draftId === "string") {
    payload.draftId = value.draftId;
  }
  if (typeof value.sessionId === "string") {
    payload.sessionId = value.sessionId;
  }
  if (value.groupingFeed === true) {
    payload.groupingFeed = true;
  }
  if (isStrings(value.groupingPhotoKeys)) {
    payload.groupingPhotoKeys = value.groupingPhotoKeys;
  }
  if (Array.isArray(value.identityPhotos)) {
    payload.identityPhotos = value.identityPhotos.flatMap((photo) =>
      isRecord(photo) && typeof photo.key === "string"
        ? [
            {
              key: photo.key,
              ...(typeof photo.role === "string" ? { role: photo.role } : {}),
              ...(typeof photo.photoId === "string" ? { photoId: photo.photoId } : {}),
            },
          ]
        : [],
    );
  }
  if (Array.isArray(value.groupingPriorGroups)) {
    payload.groupingPriorGroups = value.groupingPriorGroups.flatMap((group) =>
      isRecord(group) && isStrings(group.photoIds) ? [{ photoIds: group.photoIds }] : [],
    );
  }
  const read = value.stackRead;
  if (isRecord(read) && typeof read.groupingJobId === "string" && isStrings(read.photoKeys)) {
    payload.stackRead = { groupingJobId: read.groupingJobId, photoKeys: read.photoKeys };
  }
  return payload;
}

/**
 * The Vision queue (ADR-0093): jobs wait on their `vision_log` row, and one pool per process
 * runs identity reads, stack reads and grouping steps alike, never more than its size at once.
 * A failure that may pass is tried again after a backoff; 402 and 429 pause claiming instead and
 * do not spend a try. A job past its last try, or pending too long, ends `failed` with a code.
 */
@Injectable()
export class VisionQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VisionQueueService.name);
  private readonly clock: VisionClock;
  private readonly concurrency: number;
  private readonly pollMs: number;
  private readonly leaseMs: number;
  private readonly pauseMs: number;
  private readonly staleAfterMs: number;
  private readonly random: () => number;
  private readonly inFlight = new Set<Promise<void>>();
  private running = false;
  private loop: Promise<void> | null = null;
  private pausedUntil = 0;
  private lastSweep = Number.NEGATIVE_INFINITY;
  private woken = false;
  private wakeUp: (() => void) | null = null;

  constructor(
    private readonly visionService: VisionService,
    @Inject(DB) private readonly db: Db,
    @Optional() @Inject(VISION_QUEUE_OPTIONS) options: VisionQueueOptions = {},
  ) {
    this.clock = options.clock ?? systemClock;
    this.concurrency = options.concurrency ?? visionWorkerConcurrency(process.env);
    this.pollMs = options.pollMs ?? POLL_MS;
    this.leaseMs = options.leaseMs ?? VISION_LEASE_MS;
    this.pauseMs = options.pauseMs ?? VISION_PAUSE_MS;
    this.staleAfterMs = options.staleAfterMs ?? VISION_STALE_AFTER_MS;
    this.random = options.random ?? Math.random;
    // A grouping fed in batches queues its stack reads itself.
    visionService.useQueue(() => this.wake());
  }

  onModuleInit(): void {
    this.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop();
  }

  /** Queues a job: its photos go to the photo store, its row keeps their keys. */
  async enqueue(request: VisionJobRequest): Promise<void> {
    const payload = await this.visionService.storePhotos(request);
    await queueVisionJob(this.db, payload.jobId, payload, this.clock.now());
    this.wake();
  }

  /** Creates the VisionLog row and queues its read. Returns job id for Save reconciliation. */
  async enqueueFromSave(userId: string, photoBytes: Uint8Array, draftId?: string): Promise<string> {
    const jobId = await this.visionService.createJob(userId, { draftId });
    await this.enqueue({
      jobId,
      userId,
      kind: "identity",
      draftId,
      identityPhotos: [{ bytes: photoBytes }],
    });
    return jobId;
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.loop = this.work();
  }

  /**
   * Stops claiming. With `drain` it waits a while for the jobs it runs; whatever is still running
   * keeps its lease, which runs out so another process takes the job.
   */
  async stop({ drain = true }: { drain?: boolean } = {}): Promise<void> {
    this.running = false;
    this.wake();
    await this.loop;
    this.loop = null;
    if (drain && this.inFlight.size > 0) {
      await Promise.race([Promise.allSettled([...this.inFlight]), this.wait(DRAIN_MS)]);
    }
  }

  private wake(): void {
    this.woken = true;
    this.wakeUp?.();
  }

  private async work(): Promise<void> {
    while (this.running) {
      try {
        await this.sweepWhenDue();
        await this.fill();
      } catch (error) {
        this.logger.error(`Vision queue: ${error instanceof Error ? error.name : "error"}`);
      }
      if (!this.woken) {
        await this.wait(this.pollMs);
      }
      this.woken = false;
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.wakeUp = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      timer.unref();
      this.wakeUp = done;
    });
  }

  /** Claims jobs until the pool is full, the queue is empty or the provider asked for a pause. */
  private async fill(): Promise<void> {
    while (
      this.running &&
      this.inFlight.size < this.concurrency &&
      this.clock.now().getTime() >= this.pausedUntil
    ) {
      const job = await claimVisionJob(this.db, this.clock.now(), this.leaseMs);
      if (!job) {
        return;
      }
      const run: Promise<void> = this.run(job).finally(() => {
        this.inFlight.delete(run);
        this.wake();
      });
      this.inFlight.add(run);
    }
  }

  private async run(job: ClaimedVisionJob): Promise<void> {
    const payload = parseVisionJobPayload(job.payload);
    if (!payload) {
      await failVisionJob(this.db, job.id, "error").catch(() => undefined);
      return;
    }
    try {
      await this.visionService.processJob(payload);
      await releaseVisionJob(this.db, job.id);
    } catch (error) {
      await this.failed(job, payload, error).catch(() => {
        // The lease runs out and the job is claimed again.
      });
    }
  }

  private async failed(job: ClaimedVisionJob, payload: VisionJobPayload, error: unknown) {
    const code = failureCode(error);
    const now = this.clock.now().getTime();
    if (pausesClaiming(error)) {
      this.pausedUntil = Math.max(this.pausedUntil, now + this.pauseMs);
      this.logger.warn(`Vision provider answered ${code}: claiming paused for ${this.pauseMs} ms`);
      await retryVisionJob(this.db, job.id, { at: new Date(this.pausedUntil), code, refund: true });
      return;
    }
    if (error instanceof VisionTransientError && mayRetry(job.attempts)) {
      const at = new Date(now + retryDelayMs(job.attempts, this.random));
      await retryVisionJob(this.db, job.id, { at, code, refund: false });
      return;
    }
    await this.visionService.failJob(payload, code);
  }

  private async sweepWhenDue(): Promise<void> {
    const now = this.clock.now();
    if (now.getTime() - this.lastSweep < SWEEP_EVERY_MS) {
      return;
    }
    this.lastSweep = now.getTime();
    const swept = await sweepStaleVisionJobs(this.db, {
      cutoff: new Date(now.getTime() - this.staleAfterMs),
      now,
    });
    if (swept.length > 0) {
      this.logger.warn(`Vision queue closed ${swept.length} stale job(s) as failed`);
    }
    for (const row of swept) {
      const payload = parseVisionJobPayload(row.payload);
      if (payload) {
        await this.visionService.afterFailure(payload);
      }
    }
  }
}
