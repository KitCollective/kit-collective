import { VISION_GROUPING_CHUNK_SIZE } from "@kit/api-contract";
import { type GroupingPriorGroup, MAX_PHOTOS_PER_GROUP } from "./grouping-vision-prompt.js";
import type { VisionGroupingPhotoInput } from "./vision.adapter.js";

export type GroupingChunkGroup = { photoIds: string[]; confidence: number };

/**
 * One model call: the photos it is shown and the shirts it may add them to.
 * `null` when the call gave nothing usable.
 */
export type GroupingChunkCall = (
  photos: VisionGroupingPhotoInput[],
  priorGroups: GroupingPriorGroup[],
) => Promise<GroupingChunkGroup[] | null>;

export type ChunkedGrouping = {
  groups: GroupingChunkGroup[];
  calls: number;
  answered: number;
};

type Pile = {
  photoIds: string[];
  confidence: number;
  /** A shirt the collector already had before this run (the request's prior groups). */
  existing: boolean;
  grew: boolean;
};

/**
 * The shirts of one grouping run. Piles only grow and new ones appear: a photo once placed is
 * never moved by a later call. A run can stop between two calls and go on later from its grown
 * piles (`resume`), which is how a job that receives its photos in batches sorts them.
 */
export class GroupingPiles {
  private readonly piles: Pile[];
  private readonly pileOf = new Map<string, Pile>();

  private constructor(
    private readonly priorGroups: GroupingPriorGroup[],
    piles: Pile[],
  ) {
    this.piles = piles;
    for (const pile of piles) {
      for (const photoId of pile.photoIds) {
        this.pileOf.set(photoId, pile);
      }
    }
  }

  /** A run that has not asked the model yet. */
  static start(priorGroups: GroupingPriorGroup[]): GroupingPiles {
    return GroupingPiles.resume(priorGroups, []);
  }

  /** A run that goes on from the piles its earlier calls grew. */
  static resume(priorGroups: GroupingPriorGroup[], grown: GroupingChunkGroup[]): GroupingPiles {
    const piles: Pile[] = [];
    const used = new Set<GroupingChunkGroup>();
    for (const group of priorGroups) {
      const grownFrom = grown.find(
        (candidate) => !used.has(candidate) && candidate.photoIds.includes(group.photoIds[0] ?? ""),
      );
      if (grownFrom) {
        used.add(grownFrom);
        piles.push({ ...copyOf(grownFrom), existing: true, grew: true });
      } else {
        piles.push({ photoIds: [...group.photoIds], confidence: 0, existing: true, grew: false });
      }
    }
    for (const group of grown) {
      if (!used.has(group)) {
        piles.push({ ...copyOf(group), existing: false, grew: true });
      }
    }
    return new GroupingPiles(priorGroups, piles);
  }

  /**
   * The shirt a call ended on, to be shown again to the next call so a shirt whose photos
   * straddle two calls stays one pile. None for an existing shirt (it is carried anyway) or a
   * full one.
   */
  tailAfter(lastPhotoId: string | undefined): string[] {
    const pile = lastPhotoId ? this.pileOf.get(lastPhotoId) : undefined;
    if (!pile || pile.existing || pile.photoIds.length >= MAX_PHOTOS_PER_GROUP) {
      return [];
    }
    return [...pile.photoIds];
  }

  /**
   * One model call with `fresh` new photos, shown again the `tail` shirt's photos. Returns
   * whether the call answered; a call that fails leaves its photos unsorted.
   */
  async runCall(
    fresh: VisionGroupingPhotoInput[],
    tail: VisionGroupingPhotoInput[],
    call: GroupingChunkCall,
  ): Promise<boolean> {
    const tailIds = tail.map((photo) => photo.photoId);
    const carried =
      tailIds.length > 0 ? [...this.priorGroups, { photoIds: tailIds }] : this.priorGroups;
    const answer = await call([...tail, ...fresh], carried);
    if (!answer) {
      return false;
    }
    const shown = new Set(fresh.map((photo) => photo.photoId));
    for (const group of answer) {
      this.place(group, shown);
    }
    return true;
  }

  /** The shirts this run made or added to. */
  grown(): GroupingChunkGroup[] {
    return this.piles
      .filter((pile) => pile.grew)
      .map(({ photoIds, confidence }) => ({ photoIds: [...photoIds], confidence }));
  }

  private place(group: GroupingChunkGroup, shown: Set<string>): void {
    const known = group.photoIds.map((photoId) => this.pileOf.get(photoId)).find(Boolean);
    const added = group.photoIds.filter(
      (photoId) => !this.pileOf.has(photoId) && shown.has(photoId),
    );
    if (added.length === 0) {
      return;
    }
    const room = known ? MAX_PHOTOS_PER_GROUP - known.photoIds.length : 0;
    if (known && room > 0) {
      const taken = added.slice(0, room);
      known.photoIds.push(...taken);
      // A shirt is as sure as the least sure call that put photos in it.
      known.confidence =
        known.existing && !known.grew
          ? group.confidence
          : Math.min(known.confidence, group.confidence);
      known.grew = true;
      this.claim(known, taken);
    }
    const rest = known && room > 0 ? added.slice(room) : added;
    if (rest.length > 0) {
      const pile: Pile = {
        photoIds: rest,
        confidence: group.confidence,
        existing: false,
        grew: true,
      };
      this.piles.push(pile);
      this.claim(pile, rest);
    }
  }

  private claim(pile: Pile, photoIds: string[]): void {
    for (const photoId of photoIds) {
      this.pileOf.set(photoId, pile);
    }
  }
}

function copyOf(group: GroupingChunkGroup): { photoIds: string[]; confidence: number } {
  return { photoIds: [...group.photoIds], confidence: group.confidence };
}

export type GroupInChunksOptions = {
  chunkSize?: number;
  /**
   * The piles so far, after every call that answered while more calls are to come. Piles only
   * grow and new ones appear: a photo once placed is never moved by a later call.
   */
  onPiles?: (groups: GroupingChunkGroup[]) => Promise<void> | void;
};

/**
 * Sorts a large pile in calls of `chunkSize` new photos, one after another. Every call is told
 * the collector's existing shirts, and is shown again the shirt the previous call ended on, so a
 * shirt whose photos straddle two calls stays one pile. A call that fails loses only its own
 * photos: they stay unsorted, the piles other calls made are kept.
 */
export async function groupInChunks(
  photos: VisionGroupingPhotoInput[],
  priorGroups: GroupingPriorGroup[],
  call: GroupingChunkCall,
  { chunkSize = VISION_GROUPING_CHUNK_SIZE, onPiles }: GroupInChunksOptions = {},
): Promise<ChunkedGrouping | null> {
  const piles = GroupingPiles.start(priorGroups);
  const photoById = new Map(photos.map((photo) => [photo.photoId, photo]));

  let tail: string[] = [];
  let calls = 0;
  let answered = 0;

  for (let start = 0; start < photos.length; start += chunkSize) {
    const fresh = photos.slice(start, start + chunkSize);
    const tailPhotos = tail.flatMap((photoId) => {
      const photo = photoById.get(photoId);
      return photo ? [photo] : [];
    });

    calls += 1;
    const ok = await piles.runCall(fresh, tailPhotos, call);
    tail = ok ? piles.tailAfter(fresh[fresh.length - 1]?.photoId) : [];
    if (!ok) {
      continue;
    }
    answered += 1;

    const more = start + chunkSize < photos.length;
    const sofar = piles.grown();
    if (onPiles && more && sofar.length > 0) {
      await onPiles(sofar);
    }
  }

  const groups = piles.grown();
  return groups.length > 0 ? { groups, calls, answered } : null;
}

/** The photos of a batch-fed job: in upload order, how many calls have seen, and whether more come. */
export type GroupingFeed = {
  photoCount: number;
  consumed: number;
  finished: boolean;
};

/**
 * The next call of a batch-fed job: a full chunk as soon as `chunkSize` photos wait, and the
 * rest once the Collector has sent the last photo. `null` while a chunk is still filling.
 */
export function nextGroupingChunk(
  feed: GroupingFeed,
  chunkSize: number = VISION_GROUPING_CHUNK_SIZE,
): { start: number; end: number } | null {
  const waiting = feed.photoCount - feed.consumed;
  if (waiting >= chunkSize) {
    return { start: feed.consumed, end: feed.consumed + chunkSize };
  }
  if (feed.finished && waiting > 0) {
    return { start: feed.consumed, end: feed.photoCount };
  }
  return null;
}

/** Every photo was sent and every one has been shown to a call. */
export function groupingFeedDone(feed: GroupingFeed): boolean {
  return feed.finished && feed.consumed >= feed.photoCount;
}
