/**
 * When a Vision job is run again. Only a failure that may pass is retried: the provider was out
 * of credit (402), busy (429), down (5xx), or the call timed out or never reached it. A read that
 * got an answer, even "no match" or a photo it could not read, ends at once.
 *
 * Every kind of job is retried the same way, on the queue in `vision_log` (ADR-0093). While a
 * retry waits, the job's row stays `pending`: the stage keeps waiting for it, and the one
 * `jerseys-ready` push waits until every stack is settled. When the last try also fails the job
 * ends `failed` with a code. 402 and 429 pause the worker instead and do not spend a try.
 */

/** A Vision call that failed for a reason that may pass: worth asking again. */
export class VisionTransientError extends Error {
  /** The provider's HTTP status, when it answered. */
  readonly status?: number;

  constructor(
    readonly reason: string,
    options?: { cause?: unknown; status?: number },
  ) {
    super(`Vision call failed for now: ${reason}`, options);
    this.name = "VisionTransientError";
    this.status = options?.status;
  }
}

/** HTTP answers from the model provider that may pass: credit, timeout, rate limit, outage. */
export function isTransientVisionStatus(status: number): boolean {
  return status === 402 || status === 408 || status === 429 || status >= 500;
}

/** Tries of one job, the first included. */
export const VISION_READ_ATTEMPTS = 4;
/** The wait before the second try; it doubles each time after (2 s, 4 s, 8 s). */
export const VISION_READ_BACKOFF_MS = 2_000;
