/** The seams between the picked photos and Vision grouping: prepare, partial piles. Pure. */
import { inBatches, splitPreparedPhotos } from "./captureOverview";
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
