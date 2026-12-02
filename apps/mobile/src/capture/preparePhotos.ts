/** What "Gør fotos klar" shows while the picked photos are copied and made smaller (board Bulk 1½). Pure. */
import { copy } from "@/locales";

/** Photos shown in the deck; older ones are under these and out of sight. */
const DECK = 3;

/**
 * Each photo goes through two halves: copied out of the photo library (the picker), then made
 * smaller for Vision (the sorting). A photo counts as ready when both halves are done.
 */
export type PrepareProgress = {
  total: number;
  /** False when the photos were app files already, so only the Vision half is counted. */
  withExport: boolean;
  exported: number;
  prepared: number;
  /** The photos made ready last, oldest first. */
  deck: string[];
};

export function startPrepare(
  total: number,
  { withExport }: { withExport: boolean },
): PrepareProgress {
  return { total, withExport, exported: 0, prepared: 0, deck: [] };
}

export function photoReady(
  progress: PrepareProgress,
  half: "exported" | "prepared",
  uri: string,
): PrepareProgress {
  return {
    ...progress,
    [half]: progress[half] + 1,
    deck: [...progress.deck.filter((entry) => entry !== uri), uri].slice(-DECK),
  };
}

export type PrepareView = {
  title: string;
  counter: string;
  done: number;
  total: number;
  /** Oldest first, so the newest lies on top. */
  deck: string[];
};

export function prepareView(progress: PrepareProgress): PrepareView {
  const halves = progress.withExport ? 2 : 1;
  const work = (progress.withExport ? progress.exported : 0) + progress.prepared;
  const done = Math.min(progress.total, Math.floor(work / halves));
  return {
    title: copy.capture.prepare.title(progress.total),
    counter: copy.capture.sorting.counter(done, progress.total),
    done,
    total: progress.total,
    deck: progress.deck,
  };
}
