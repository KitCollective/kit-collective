/**
 * The state of a grouping job that receives its photos in batches (open, append, finish).
 * Kept on the job's `vision_log` row without a schema change: the uploaded photo keys in
 * `photo_keys` (a JSON array of strings, in upload order, as for identity jobs), the rest in
 * `grouping_result` beside the `groups` the app reads. Pure.
 */
import type { GroupingChunkGroup, GroupingFeed } from "./vision-grouping-chunks.js";

export const GROUPING_PHOTO_PREFIX = "vision-grouping";

/** No more photos than this on one job: a bulk add is about a hundred. */
export const GROUPING_FEED_MAX_PHOTOS = 500;

export type GroupingFeedState = {
  groups: GroupingChunkGroup[];
  feed: {
    sessionId?: string;
    priorGroups: Array<{ photoIds: string[] }>;
    consumed: number;
    finished: boolean;
    calls: number;
    answered: number;
    /** The identity read started for each stack, by the stack's first photo. */
    reads: StackRead[];
    /** Every stack is read and the Collector was told: nothing more happens on this job. */
    readsSettled: boolean;
  };
};

export type StackRead = { stackId: string; jobId: string };

/** Where one uploaded photo of a job lives in R2. */
export function groupingPhotoKey(jobId: string, photoId: string): string {
  return `${GROUPING_PHOTO_PREFIX}/${jobId}/${photoId}.jpg`;
}

/** The photoId a key was made from, or null for a key of another shape. */
export function photoIdOfGroupingKey(key: string): string | null {
  const match = /^vision-grouping\/[^/]+\/([^/]+)\.jpg$/.exec(key);
  return match?.[1] ?? null;
}

export function openFeedState(input: {
  sessionId?: string;
  priorGroups?: Array<{ photoIds: string[] }>;
}): GroupingFeedState {
  return {
    groups: [],
    feed: {
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      priorGroups: input.priorGroups ?? [],
      consumed: 0,
      finished: false,
      calls: 0,
      answered: 0,
      reads: [],
      readsSettled: false,
    },
  };
}

/** The feed state of a batch-fed job, or null for a job sent whole (the inline request). */
export function parseFeedState(raw: string | null | undefined): GroupingFeedState | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.feed) || !Array.isArray(parsed.groups)) {
      return null;
    }
    const feed = parsed.feed;
    return {
      groups: parsed.groups.flatMap((group) =>
        isRecord(group) && Array.isArray(group.photoIds)
          ? [
              {
                photoIds: group.photoIds.filter((id): id is string => typeof id === "string"),
                confidence: typeof group.confidence === "number" ? group.confidence : 0,
              },
            ]
          : [],
      ),
      feed: {
        ...(typeof feed.sessionId === "string" ? { sessionId: feed.sessionId } : {}),
        priorGroups: Array.isArray(feed.priorGroups)
          ? feed.priorGroups.flatMap((group) =>
              isRecord(group) && Array.isArray(group.photoIds)
                ? [
                    {
                      photoIds: group.photoIds.filter((id): id is string => typeof id === "string"),
                    },
                  ]
                : [],
            )
          : [],
        consumed: numberOr(feed.consumed, 0),
        finished: feed.finished === true,
        calls: numberOr(feed.calls, 0),
        answered: numberOr(feed.answered, 0),
        reads: Array.isArray(feed.reads)
          ? feed.reads.flatMap((read) =>
              isRecord(read) && typeof read.stackId === "string" && typeof read.jobId === "string"
                ? [{ stackId: read.stackId, jobId: read.jobId }]
                : [],
            )
          : [],
        readsSettled: feed.readsSettled === true,
      },
    };
  } catch {
    return null;
  }
}

export function serializeFeedState(state: GroupingFeedState): string {
  return JSON.stringify(state);
}

export function parsePhotoKeyList(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((key): key is string => typeof key === "string")
      : [];
  } catch {
    return [];
  }
}

/** The keys after a batch: new photos join at the end, a photo sent again keeps its place. */
export function appendPhotoKeys(keys: string[], added: string[]): string[] {
  const known = new Set(keys);
  const next = [...keys];
  for (const key of added) {
    if (!known.has(key)) {
      known.add(key);
      next.push(key);
    }
  }
  return next;
}

export function feedOf(state: GroupingFeedState, photoCount: number): GroupingFeed {
  return { photoCount, consumed: state.feed.consumed, finished: state.feed.finished };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
