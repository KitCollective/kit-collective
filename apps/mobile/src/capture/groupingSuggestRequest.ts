import {
  VISION_GROUPING_CHUNK_SIZE,
  type VisionGroupingSuggestRequest,
  visionGroupingSuggestRequestSchema,
} from "@kit/api-contract";
import { isUuid } from "./captureSession";

export type GroupingPreparedPhoto = {
  photoId: string;
  contentBase64: string;
};

/** Client-side contract check. Invalid sessionId is dropped (optional) so photoIds can still POST. */
export function buildGroupingSuggestRequest(input: {
  sessionId: string;
  photos: GroupingPreparedPhoto[];
  priorGroups: Array<{ photoIds: string[] }>;
}): VisionGroupingSuggestRequest | null {
  const photos = input.photos.filter(
    (photo) => isUuid(photo.photoId) && photo.contentBase64.length > 0,
  );
  const priorGroups = input.priorGroups
    .map((group) => ({ photoIds: group.photoIds.filter((photoId) => isUuid(photoId)) }))
    .filter((group) => group.photoIds.length > 0);

  if (photos.length < 2 && (photos.length < 1 || priorGroups.length === 0)) {
    return null;
  }

  const parsed = visionGroupingSuggestRequestSchema.safeParse({
    sessionId: isUuid(input.sessionId) ? input.sessionId : undefined,
    photos,
    priorGroups: priorGroups.length > 0 ? priorGroups : undefined,
  });
  return parsed.success ? parsed.data : null;
}

/** On-screen wait per grouping call the API makes; a call of twenty photos takes about 4 s. */
const GROUPING_WAIT_PER_CALL_MS = 15_000;
/** However large the pile, "Vision svarede ikke" shows after this. The run still lands later. */
const GROUPING_WAIT_CAP_MS = 180_000;

/**
 * How long the overview waits for Vision to sort `photoCount` photos. The API sorts a large pile
 * in calls of `VISION_GROUPING_CHUNK_SIZE`, one after another, so the wait grows with the calls.
 */
export function groupingTimeoutMs(photoCount: number): number {
  const calls = Math.max(1, Math.ceil(photoCount / VISION_GROUPING_CHUNK_SIZE));
  return Math.min(calls * GROUPING_WAIT_PER_CALL_MS, GROUPING_WAIT_CAP_MS);
}

/**
 * Fast Refresh keeps refs (`startedFingerprint`) while resetting `analyzing`.
 * Skip only while a run is live or this fingerprint already failed — not because
 * we once touched the key.
 */
export function shouldBeginGroupingStart(input: {
  jobKey: string | null;
  analyzing: boolean;
  failed: boolean;
}): boolean {
  return Boolean(input.jobKey) && !input.analyzing && !input.failed;
}

export function closeGroupingRun(reason: "timeout" | "error" | "skip" | "complete"): {
  analyzing: false;
  failed: boolean;
} {
  return { analyzing: false, failed: reason !== "complete" };
}

/**
 * One tick of the job poll. Only time with the app on screen counts, so a Collector who closed it
 * comes back to the piles rather than "Vision svarede ikke", and a hidden app never reads the
 * result, which is what lets the API send "sorting is done".
 */
export function groupingPollTick(input: {
  appState: string | null;
  onScreenMs: number;
  timeoutMs: number;
}): "wait" | "timeout" | "fetch" {
  if (input.appState === "background" || input.appState === "inactive") {
    return "wait";
  }
  return input.onScreenMs >= input.timeoutMs ? "timeout" : "fetch";
}
