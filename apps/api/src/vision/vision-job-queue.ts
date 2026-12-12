/**
 * Vision jobs are queued on `vision_log` itself (ADR-0093). A row is waiting when it is `pending`
 * with a `next_run_at`; a worker claims it with `FOR UPDATE SKIP LOCKED` and holds it until
 * `locked_until`. Claiming clears `next_run_at`, so a job queued again while it runs (a new batch
 * of photos for a grouping) is claimed again once the run lets go. A lease that runs out, because
 * the process stopped, makes the job claimable again.
 */
import type { VisionJobKind } from "@kit/api-contract";
import type { Db } from "@kit/db";
import { visionLog } from "@kit/db";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { VisionJobPayload } from "./vision.service.js";
import {
  VISION_READ_ATTEMPTS,
  VISION_READ_BACKOFF_MS,
  VisionTransientError,
} from "./vision-read-retry.js";

export type VisionClock = { now(): Date };

export const systemClock: VisionClock = { now: () => new Date() };

/** How long a claim holds a job; a process that stops lets its jobs go when this runs out. */
export const VISION_LEASE_MS = 5 * 60_000;
/** How long the worker claims nothing after the provider said 402 (credit) or 429 (rate). */
export const VISION_PAUSE_MS = 60_000;
/** A job still pending this long after it last moved is closed as failed (`stale`). */
export const VISION_STALE_AFTER_MS = 30 * 60_000;

/** Why a job last failed: a short code, never photo data or model text. */
export type VisionFailureCode = `http_${number}` | "timeout" | "network" | "error" | "stale";

export function failureCode(error: unknown): VisionFailureCode {
  if (error instanceof VisionTransientError) {
    if (error.status) {
      return `http_${error.status}`;
    }
    return error.reason === "timeout" ? "timeout" : "network";
  }
  return "error";
}

/** The provider asked us to stop for a while: the job waits, its tries are not spent. */
export function pausesClaiming(error: unknown): boolean {
  return error instanceof VisionTransientError && (error.status === 402 || error.status === 429);
}

/**
 * The wait after `failedTries` failed tries: 2 s, 4 s, 8 s, each between 75% and 125% of that so
 * jobs that failed together do not all come back at once.
 */
export function retryDelayMs(failedTries: number, random: () => number): number {
  const base = VISION_READ_BACKOFF_MS * 2 ** (failedTries - 1);
  return Math.round(base * (0.75 + random() * 0.5));
}

export function mayRetry(attempts: number): boolean {
  return attempts < VISION_READ_ATTEMPTS;
}

/**
 * The queue's job types. Each has its own lease, its own count of claimed jobs and its own limit;
 * all share the one pool. The type follows from the row's `kind`, so the table needs no column.
 */
export type VisionJobType = "group" | "identify";

/** A stack read is an `identity` row, so it is an `identify` job. */
export const VISION_JOB_TYPE_OF_KIND = {
  grouping: "group",
  identity: "identify",
} as const satisfies Record<VisionJobKind, VisionJobType>;

export const VISION_JOB_TYPES = ["group", "identify"] as const satisfies readonly VisionJobType[];

const KIND_OF_TYPE = {
  group: "grouping",
  identify: "identity",
} as const satisfies Record<VisionJobType, VisionJobKind>;

export type ClaimedVisionJob = {
  id: string;
  type: VisionJobType;
  attempts: number;
  payload: unknown;
};

/** Puts a job in line to run at `at`. */
export async function queueVisionJob(db: Db, payload: VisionJobPayload, at: Date) {
  await db
    .update(visionLog)
    .set({ payload, nextRunAt: at })
    .where(and(eq(visionLog.id, payload.jobId), eq(visionLog.status, "pending")));
}

/**
 * Claims the job of one of `types` that has waited longest, or one whose lease ran out, holds it
 * for its type's lease and counts a try.
 */
export async function claimVisionJob(
  db: Db,
  now: Date,
  input: { types: readonly VisionJobType[]; leaseMs: Record<VisionJobType, number> },
): Promise<ClaimedVisionJob | null> {
  if (input.types.length === 0) {
    return null;
  }
  const until = (type: VisionJobType) => new Date(now.getTime() + input.leaseMs[type]);
  const kinds = sql.join(
    input.types.map((type) => sql`${KIND_OF_TYPE[type]}`),
    sql`, `,
  );
  const result = await db.execute<{
    id: string;
    kind: VisionJobKind;
    attempts: number;
    payload: unknown;
  }>(sql`
    UPDATE vision_log
    SET locked_until = CASE WHEN kind = 'grouping'
          THEN ${until("group")}::timestamptz ELSE ${until("identify")}::timestamptz END,
        next_run_at = NULL,
        attempts = attempts + 1
    WHERE id = (
      SELECT id FROM vision_log
      WHERE status = 'pending'
        AND kind IN (${kinds})
        AND ((locked_until IS NULL AND next_run_at <= ${now}) OR locked_until <= ${now})
      ORDER BY coalesce(next_run_at, locked_until)
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, kind, attempts, payload`);
  const row = result.rows[0];
  return row
    ? {
        id: row.id,
        type: VISION_JOB_TYPE_OF_KIND[row.kind],
        attempts: row.attempts,
        payload: row.payload,
      }
    : null;
}

/** A run ended: let the job go. A job still pending (a grouping waiting for photos) starts over. */
export async function releaseVisionJob(db: Db, id: string) {
  await db
    .update(visionLog)
    .set({
      lockedUntil: null,
      attempts: sql`CASE WHEN ${visionLog.status} = 'pending' THEN 0 ELSE ${visionLog.attempts} END`,
    })
    .where(eq(visionLog.id, id));
}

/** Runs the job again at `at`. A pause gives back the try the claim counted. */
export async function retryVisionJob(
  db: Db,
  id: string,
  input: { at: Date; code: VisionFailureCode; refund: boolean },
) {
  await db
    .update(visionLog)
    .set({
      lockedUntil: null,
      nextRunAt: input.at,
      lastError: input.code,
      attempts: input.refund ? sql`greatest(${visionLog.attempts} - 1, 0)` : visionLog.attempts,
    })
    .where(and(eq(visionLog.id, id), eq(visionLog.status, "pending")));
}

/** Ends a job `failed` with a code. Returns its payload, or null when it had already ended. */
export async function failVisionJob(
  db: Db,
  id: string,
  code: VisionFailureCode,
): Promise<{ payload: unknown } | null> {
  const [row] = await db
    .update(visionLog)
    .set({
      status: "failed",
      lastError: code,
      lockedUntil: null,
      nextRunAt: null,
      updatedAt: new Date(),
    })
    .where(and(eq(visionLog.id, id), eq(visionLog.status, "pending")))
    .returning({ payload: visionLog.payload });
  return row ?? null;
}

/** Closes every job pending since before `cutoff` that no live lease holds. */
export async function sweepStaleVisionJobs(
  db: Db,
  input: { cutoff: Date; now: Date },
): Promise<Array<{ id: string; payload: unknown }>> {
  return db
    .update(visionLog)
    .set({ status: "failed", lastError: "stale", lockedUntil: null, nextRunAt: null })
    .where(
      and(
        eq(visionLog.status, "pending"),
        lte(visionLog.updatedAt, input.cutoff),
        or(isNull(visionLog.lockedUntil), lte(visionLog.lockedUntil, input.now)),
      ),
    )
    .returning({ id: visionLog.id, payload: visionLog.payload });
}
