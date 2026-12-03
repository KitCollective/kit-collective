import type { CaptureJerseyDraft } from "./captureSessionTypes";
import { draftPhotoFingerprint } from "./confirmVisionScope";

export function identityRunKey(draft: CaptureJerseyDraft): string {
  return `${draft.id}:${draftPhotoFingerprint(draft) ?? ""}`;
}

/** A draft is ready for identity as soon as it holds a photo. */
export function isDraftReadyForIdentityJob(draft: CaptureJerseyDraft): boolean {
  return draft.photos.length > 0;
}

/** A landed read for exactly these photos is not asked again. */
export function isIdentityReadNeeded(draft: CaptureJerseyDraft): boolean {
  return draft.identityRead?.key !== identityRunKey(draft);
}

/** Confirm tabs are `drafts` order — jersey 1, then 2, then 3. Skip drafts with no photos. */
export function orderedIdentityDrafts(
  drafts: ReadonlyArray<CaptureJerseyDraft>,
): CaptureJerseyDraft[] {
  return drafts.filter((draft) => isDraftReadyForIdentityJob(draft));
}

export function identityQueueFingerprint(drafts: ReadonlyArray<CaptureJerseyDraft>): string {
  return orderedIdentityDrafts(drafts)
    .map((draft) => identityRunKey(draft))
    .join("|");
}

/**
 * Next jersey to identify, always the leftmost tab that has not started.
 * Never prefers the active/last-filled tab over jersey 1.
 */
export function nextQueuedIdentityDraft(
  drafts: ReadonlyArray<CaptureJerseyDraft>,
  startedKeys: ReadonlySet<string>,
): CaptureJerseyDraft | undefined {
  return orderedIdentityDrafts(drafts).find(
    (draft) => isIdentityReadNeeded(draft) && !startedKeys.has(identityRunKey(draft)),
  );
}

/**
 * Identity reads that run at once. Each read is seconds of Vision, so a run of seven jerseys one
 * after the other leaves the last one reading for half a minute. The API runs eight jobs at once.
 */
export const IDENTITY_PARALLEL_READS = 3;

/** How many reads are running now, shared by every pump of one screen. */
export type IdentityReadSlots = { running: number };

/**
 * Starts reads while there is room: `start` begins the next one, or returns null when nothing is
 * left to read now. Each read that ends calls `onSettled`, which pumps again. Returns how many
 * reads this call started.
 */
export function pumpIdentityReads(
  slots: IdentityReadSlots,
  limit: number,
  start: () => Promise<unknown> | null,
  onSettled: () => void,
): number {
  let started = 0;
  while (slots.running < limit) {
    const read = start();
    if (!read) {
      break;
    }
    slots.running += 1;
    started += 1;
    void read
      .catch(() => undefined)
      .finally(() => {
        slots.running -= 1;
        onSettled();
      });
  }
  return started;
}

export const IDENTITY_TIMEOUT_ERROR = "IDENTITY_TIMEOUT";

/** Photo prepare, POST, and poll share one budget so a hang cannot lock Confirm on jersey 1. */
export function remainingIdentityBudget(
  startedAt: number,
  budgetMs: number,
  now = Date.now(),
): number {
  return budgetMs - (now - startedAt);
}

export function raceWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  if (ms <= 0) {
    return Promise.reject(new Error(IDENTITY_TIMEOUT_ERROR));
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(IDENTITY_TIMEOUT_ERROR)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Skeleton stops without claiming a catalog miss. */
export function identitySettledSnapshot(): {
  fieldPreselect: Record<string, never>;
  suggestions: null;
  catalogMiss: false;
} {
  return { fieldPreselect: {}, suggestions: null, catalogMiss: false };
}

/** Data chrome follows the open tab — identity never steals the active draft. */
export function shouldSyncIdentityChrome(
  inFlightDraftId: string | null,
  activeDraftId: string | null,
): boolean {
  return inFlightDraftId !== null && inFlightDraftId === activeDraftId;
}

export function withDraftId(ids: ReadonlySet<string>, draftId: string): ReadonlySet<string> {
  return new Set(ids).add(draftId);
}

export function withoutDraftId(ids: ReadonlySet<string>, draftId: string): ReadonlySet<string> {
  if (!ids.has(draftId)) {
    return ids;
  }
  const next = new Set(ids);
  next.delete(draftId);
  return next;
}

/** Kick the queue when a jersey gains photos, not on tab switches. */
export function shouldAttemptIdentityQueue(input: {
  hasAccessToken: boolean;
  queueFingerprint: string;
  previousFingerprint: string | null;
}): boolean {
  if (!input.hasAccessToken || input.queueFingerprint.length === 0) {
    return false;
  }
  if (input.previousFingerprint === null) {
    return true;
  }
  return input.previousFingerprint !== input.queueFingerprint;
}
