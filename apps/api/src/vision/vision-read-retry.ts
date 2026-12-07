/**
 * When a Vision read is asked again. Only a failure that may pass is retried: the provider was
 * out of credit (402), busy (429), down (5xx), or the call timed out or never reached it. A read
 * that got an answer, even "no match" or a photo it could not read, ends at once.
 *
 * Only the stack reads of a batch-fed grouping job are retried (`visionJobAttempts`). While a
 * retry waits, the read's row stays `pending`: the stage keeps waiting for it, and the one
 * `jerseys-ready` push waits until every stack is settled. When the last attempt also fails the
 * read ends `failed`.
 */
import type { VisionJobPayload } from "./vision.service.js";

/** A Vision call that failed for a reason that may pass: worth asking again. */
export class VisionTransientError extends Error {
  constructor(reason: string, options?: { cause?: unknown }) {
    super(`Vision call failed for now: ${reason}`, options);
    this.name = "VisionTransientError";
  }
}

/** HTTP answers from the model provider that may pass: credit, timeout, rate limit, outage. */
export function isTransientVisionStatus(status: number): boolean {
  return status === 402 || status === 408 || status === 429 || status >= 500;
}

/** Tries of one stack read, the first included. */
export const VISION_READ_ATTEMPTS = 4;
/** The wait before the second try; it doubles each time after (2 s, 4 s, 8 s). */
export const VISION_READ_BACKOFF_MS = 2_000;

/** How many tries a job gets: stack reads are retried, every other job runs once. */
export function visionJobAttempts(payload: Pick<VisionJobPayload, "stackRead">): number {
  return payload.stackRead ? VISION_READ_ATTEMPTS : 1;
}

/** The wait after `failedTries` failed tries, as BullMQ's `exponential` backoff counts it. */
export function visionReadBackoffMs(failedTries: number, baseMs = VISION_READ_BACKOFF_MS): number {
  return baseMs * 2 ** (failedTries - 1);
}

/** Which try a job is on, so the last one ends the read instead of asking for another. */
export type VisionJobAttempt = { final: boolean };

export const ONLY_ATTEMPT: VisionJobAttempt = { final: true };
