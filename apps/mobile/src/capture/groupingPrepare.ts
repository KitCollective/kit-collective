/** The seams between the picked photos and Vision grouping: prepare, partial piles. Pure. */
import type { VisionGroupingOpenRequest } from "@kit/api-contract";
import { inBatches, splitPreparedPhotos } from "./captureOverview";
import { isUuid } from "./captureSession";
import type { CaptureSessionState } from "./captureSessionTypes";

/** Photos read and shrunk at once; a pile of sixteen in parallel stalls a slow device. */
const GROUPING_PREPARE_BATCH = 4;

export type PreparedGroupingPhoto = { photoId: string; contentBase64: string };

/**
 * Prepares each photo on its own, so one that fails never takes the others down with it, and
 * tells each one that is ready as soon as it is (for "Gør fotos klar").
 */
export async function prepareGroupingPhotos(
  state: CaptureSessionState,
  uris: string[],
  deps: { read: (uri: string) => Promise<string>; onPrepared?: (uri: string) => void },
) {
  const prepared: PromiseSettledResult<PreparedGroupingPhoto>[] = [];
  for (const batch of inBatches(uris, GROUPING_PREPARE_BATCH)) {
    prepared.push(
      ...(await Promise.allSettled(
        batch.map(async (uri): Promise<PreparedGroupingPhoto> => {
          const contentBase64 = await deps.read(uri);
          deps.onPrepared?.(uri);
          return { photoId: state.photoIdByUri?.[uri] ?? "", contentBase64 };
        }),
      )),
    );
  }
  return splitPreparedPhotos(uris, prepared);
}

/**
 * The request that opens a grouping job, or null when there is nothing to sort: one lone photo
 * with no jersey to join. Ids that are not uuids are left out, as the API would refuse them.
 */
export function groupingOpenRequest(input: {
  sessionId: string;
  photoCount: number;
  priorGroups: Array<{ photoIds: string[] }>;
}): VisionGroupingOpenRequest | null {
  const priorGroups = input.priorGroups
    .map((group) => ({ photoIds: group.photoIds.filter((photoId) => isUuid(photoId)) }))
    .filter((group) => group.photoIds.length > 0);
  if (input.photoCount < 1 || (input.photoCount < 2 && priorGroups.length === 0)) {
    return null;
  }
  return {
    ...(isUuid(input.sessionId) ? { sessionId: input.sessionId } : {}),
    ...(priorGroups.length > 0 ? { priorGroups } : {}),
  };
}

/** Batches waiting behind the one being sent before making photos small pauses for the upload. */
const UPLOAD_BATCHES_AHEAD = 2;

export type GroupingUploadOutcome = {
  /** Photos the server has, in the order they went. */
  uploadedUris: string[];
  /** Photos that could not be made small or whose batch did not go through (Prøv igen). */
  failedUris: string[];
};

/**
 * Makes the photos small and uploads them in batches of `batchSize` as they are ready, so the
 * server can sort the first ones while the rest are still on the phone. One batch is sent at a
 * time, and making photos small pauses when a slow upload falls behind, so only a few batches of
 * photo data are ever held at once. A photo counts (`onUploaded`) when its batch is uploaded.
 */
export async function uploadGroupingInBatches(
  state: CaptureSessionState,
  uris: string[],
  deps: {
    batchSize: number;
    read: (uri: string) => Promise<string>;
    send: (photos: PreparedGroupingPhoto[]) => Promise<void>;
    onUploaded?: (uri: string) => void;
  },
): Promise<GroupingUploadOutcome> {
  const uploaded: string[] = [];
  const failed = new Set<string>();
  let ready: Array<{ uri: string; photo: PreparedGroupingPhoto }> = [];
  let sending: Promise<void> = Promise.resolve();
  let queued = 0;

  const queue = (batch: typeof ready) => {
    queued += 1;
    sending = sending.then(async () => {
      try {
        await deps.send(batch.map((entry) => entry.photo));
        for (const { uri } of batch) {
          uploaded.push(uri);
          deps.onUploaded?.(uri);
        }
      } catch {
        for (const { uri } of batch) {
          failed.add(uri);
        }
      } finally {
        queued -= 1;
      }
    });
  };

  for (const group of inBatches(uris, GROUPING_PREPARE_BATCH)) {
    if (queued > UPLOAD_BATCHES_AHEAD) {
      await sending;
    }
    const results = await Promise.allSettled(
      group.map(async (uri) => ({
        photoId: state.photoIdByUri?.[uri] ?? "",
        contentBase64: await deps.read(uri),
      })),
    );
    for (const [index, uri] of group.entries()) {
      const result = results[index];
      if (result?.status === "fulfilled") {
        ready.push({ uri, photo: result.value });
      } else {
        failed.add(uri);
      }
    }
    while (ready.length >= deps.batchSize) {
      queue(ready.slice(0, deps.batchSize));
      ready = ready.slice(deps.batchSize);
    }
  }
  if (ready.length > 0) {
    queue(ready);
  }
  await sending;
  return { uploadedUris: uploaded, failedUris: uris.filter((uri) => failed.has(uri)) };
}

/**
 * The piles of a result that still change something: a pile whose photos all have their jersey
 * already was placed by an earlier look at the same run.
 */
export function groupsStillToPlace<G extends { photoIds: string[] }>(
  state: CaptureSessionState,
  groups: readonly G[],
): G[] {
  const loose = new Set(state.unboundUris.map((uri) => state.photoIdByUri?.[uri]));
  return groups.filter((group) => group.photoIds.some((photoId) => loose.has(photoId)));
}

/**
 * While Vision sorts, the pile holding the newest placed photo may still get photos from the
 * next call, so its jersey is read once it has stopped growing. None once sorting has ended.
 */
export function growingPileId(
  state: CaptureSessionState,
  { analyzing }: { analyzing: boolean },
): string | null {
  if (!analyzing) {
    return null;
  }
  const loose = new Set(state.unboundUris);
  const newest = [...state.orderedUris].reverse().find((uri) => !loose.has(uri));
  if (!newest) {
    return null;
  }
  return (
    state.drafts.find((draft) => draft.photos.some((photo) => photo.uri === newest))?.id ?? null
  );
}
