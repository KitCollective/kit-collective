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
  const piles: Pile[] = priorGroups.map((group) => ({
    photoIds: [...group.photoIds],
    confidence: 0,
    existing: true,
    grew: false,
  }));
  const pileOf = new Map<string, Pile>();
  for (const pile of piles) {
    for (const photoId of pile.photoIds) {
      pileOf.set(photoId, pile);
    }
  }
  const photoById = new Map(photos.map((photo) => [photo.photoId, photo]));

  let tail: Pile | null = null;
  let calls = 0;
  let answered = 0;

  for (let start = 0; start < photos.length; start += chunkSize) {
    const fresh = photos.slice(start, start + chunkSize);
    const tailPhotos = (tail?.photoIds ?? []).flatMap((photoId) => {
      const photo = photoById.get(photoId);
      return photo ? [photo] : [];
    });
    const carried = tail ? [...priorGroups, { photoIds: [...tail.photoIds] }] : priorGroups;

    calls += 1;
    const answer = await call([...tailPhotos, ...fresh], carried);
    tail = null;
    if (!answer) {
      continue;
    }
    answered += 1;

    for (const group of answer) {
      const known = group.photoIds.map((photoId) => pileOf.get(photoId)).find(Boolean);
      const added = group.photoIds.filter(
        (photoId) => !pileOf.has(photoId) && photoById.has(photoId),
      );
      if (added.length === 0) {
        continue;
      }
      const room = known ? MAX_PHOTOS_PER_GROUP - known.photoIds.length : 0;
      if (known && room > 0) {
        known.photoIds.push(...added.slice(0, room));
        // A shirt is as sure as the least sure call that put photos in it.
        known.confidence =
          known.existing && !known.grew
            ? group.confidence
            : Math.min(known.confidence, group.confidence);
        known.grew = true;
        claim(pileOf, known, added.slice(0, room));
      }
      const rest = known && room > 0 ? added.slice(room) : added;
      if (rest.length > 0) {
        const pile: Pile = {
          photoIds: rest,
          confidence: group.confidence,
          existing: false,
          grew: true,
        };
        piles.push(pile);
        claim(pileOf, pile, rest);
      }
    }

    const last = fresh[fresh.length - 1];
    const endPile = last ? pileOf.get(last.photoId) : undefined;
    // An existing shirt is carried anyway; a full one cannot take another photo.
    if (endPile && !endPile.existing && endPile.photoIds.length < MAX_PHOTOS_PER_GROUP) {
      tail = endPile;
    }

    const more = start + chunkSize < photos.length;
    const sofar = grownGroups(piles);
    if (onPiles && more && sofar.length > 0) {
      await onPiles(sofar);
    }
  }

  const groups = grownGroups(piles);
  return groups.length > 0 ? { groups, calls, answered } : null;
}

function grownGroups(piles: Pile[]): GroupingChunkGroup[] {
  return piles
    .filter((pile) => pile.grew)
    .map(({ photoIds, confidence }) => ({ photoIds: [...photoIds], confidence }));
}

function claim(pileOf: Map<string, Pile>, pile: Pile, photoIds: string[]): void {
  for (const photoId of photoIds) {
    pileOf.set(photoId, pile);
  }
}
