/**
 * The app's own photo picker (board Bulk 1): which picker opens, what is chosen when it does,
 * and how the chosen photos leave it. Pure; the library is handed in.
 */
import { copy } from "@/locales";
import { inBatches } from "./captureOverview";
import type { LibraryPhoto, PhotoLibrary } from "./photoLibraryTypes";

export type PickerTab = "today" | "recent" | "albums";

/** Four or more photos are sorted into jerseys; fewer go straight to Confirm. */
const SORTED_FROM = 4;
const EXPORT_BATCH = 4;

/** The system picker needs no access, so it is what a no, a limited yes or a failure get. */
export async function pickWithBestGalleryPicker<T>(input: {
  library: PhotoLibrary | null;
  own: (library: PhotoLibrary) => Promise<T>;
  system: () => Promise<T>;
}): Promise<T> {
  const { library } = input;
  const full = library ? await library.requestFullAccess().catch(() => false) : false;
  return library && full ? input.own(library) : input.system();
}

export type PickerOpening = { tab: PickerTab; today: LibraryPhoto[]; picked: string[] };

/** Today's photos are chosen already, in the order they were taken. */
export async function loadOpening(library: PhotoLibrary, now: number): Promise<PickerOpening> {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const today = await library.photos({ since: midnight, oldestFirst: true });
  return {
    tab: today.length > 0 ? "today" : "recent",
    today,
    picked: today.map((photo) => photo.id),
  };
}

export function togglePicked(picked: string[], id: string): string[] {
  return picked.includes(id) ? picked.filter((entry) => entry !== id) : [...picked, id];
}

/**
 * Today's photos are chosen for the Collector only while Today is where they choose. Leaving it
 * untouched drops them, so photos chosen elsewhere are never sorted together with unseen ones.
 */
export function pickedAfterLeavingToday(picked: string[], state: { touched: boolean }): string[] {
  return state.touched ? picked : [];
}

/** Chooses every photo shown, or takes them all out when every one is chosen already. */
export function toggleAllPicked(picked: string[], shown: string[]): string[] {
  if (shown.every((id) => picked.includes(id))) {
    return picked.filter((id) => !shown.includes(id));
  }
  return [...picked, ...shown.filter((id) => !picked.includes(id))];
}

/** Four or more photos are sorted into jerseys; fewer go straight to one jersey. */
export function sortsPicked(count: number): boolean {
  return count >= SORTED_FROM;
}

export function pickButtonLabel(count: number): string {
  if (count === 0) {
    return copy.capture.pick.choose;
  }
  return sortsPicked(count) ? copy.capture.pick.sort(count) : copy.capture.pick.use(count);
}

/**
 * Copies the chosen photos into app files, in order. A photo that cannot be fetched (still only
 * in iCloud, say) is named in `failed`, never dropped without saying.
 */
export async function exportPickedPhotos(
  ids: string[],
  deps: {
    fileUri: (id: string) => Promise<string>;
    toJpeg: (uri: string) => Promise<string>;
    /** Each copied photo as soon as it is done, for "Gør fotos klar". */
    onExported?: (uri: string) => void;
  },
): Promise<{ uris: string[]; failed: string[] }> {
  const uris: string[] = [];
  const failed: string[] = [];
  for (const batch of inBatches(ids, EXPORT_BATCH)) {
    const results = await Promise.allSettled(
      batch.map(async (id) => {
        const uri = await deps.toJpeg(await deps.fileUri(id));
        deps.onExported?.(uri);
        return uri;
      }),
    );
    for (const [index, result] of results.entries()) {
      if (result.status === "fulfilled") {
        uris.push(result.value);
      } else {
        failed.push(batch[index] ?? "");
      }
    }
  }
  return { uris, failed };
}
