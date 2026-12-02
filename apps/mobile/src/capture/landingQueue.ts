/**
 * The order and pace in which found jerseys land as rows on the sorting screen (storyboard
 * "Fra bunke til trøjer"). Pure.
 *
 * The animation follows what Vision has really found and never holds it back: jerseys wait in a
 * queue, the first gets the full moment, the rest go fast, and a long queue lands at once.
 */

export type LandingMode = "hero" | "fast" | "instant";

export type LandingQueue = {
  /** Jerseys shown as rows, newest first. */
  landed: string[];
  /** Found, waiting for their turn, oldest first. */
  waiting: string[];
  playing: { draftId: string; mode: LandingMode } | null;
  /** The run has had its one full moment (or no longer can). */
  heroPlayed: boolean;
};

export type LandingOptions = {
  /** Reduce motion: every jersey lands at once, as a change of state. */
  reduced: boolean;
  /** Vision is still sorting. Once it has ended, nothing gets the full moment. */
  sorting: boolean;
};

/** Jerseys that may wait their turn; the oldest beyond this land at once. */
export const LANDING_BACKLOG = 3;

/** How long each path takes on screen, in ms (the prototype's beats). */
const DURATION: Record<LandingMode, number> = { hero: 2800, fast: 700, instant: 0 };

export function landingDuration(mode: LandingMode): number {
  return DURATION[mode];
}

/** Piles there already, from an earlier visit: rows at once, with no moment. */
export function emptyLandingQueue(existing: readonly string[] = []): LandingQueue {
  return {
    landed: [...existing].reverse(),
    waiting: [],
    playing: null,
    heroPlayed: existing.length > 0,
  };
}

/** The jerseys found so far, in the order they formed. New ones queue, gone ones are forgotten. */
export function piecesFound(
  queue: LandingQueue,
  draftIds: readonly string[],
  options: LandingOptions,
): LandingQueue {
  const present = new Set(draftIds);
  const known = new Set([
    ...queue.landed,
    ...queue.waiting,
    ...(queue.playing ? [queue.playing.draftId] : []),
  ]);
  const playing = queue.playing && present.has(queue.playing.draftId) ? queue.playing : null;
  return advance(
    {
      ...queue,
      landed: queue.landed.filter((id) => present.has(id)),
      waiting: [
        ...queue.waiting.filter((id) => present.has(id)),
        ...draftIds.filter((id) => !known.has(id)),
      ],
      playing,
    },
    options,
  );
}

/** The playing jersey has landed; the next one starts. */
export function landingFinished(queue: LandingQueue, options: LandingOptions): LandingQueue {
  if (!queue.playing) {
    return advance(queue, options);
  }
  return advance(
    { ...queue, landed: [queue.playing.draftId, ...queue.landed], playing: null },
    options,
  );
}

function advance(queue: LandingQueue, options: LandingOptions): LandingQueue {
  let next = queue;
  // A long queue would make the animation the wait itself: the oldest land at once.
  const limit = options.reduced ? 0 : LANDING_BACKLOG;
  while (next.waiting.length > limit) {
    const [oldest, ...rest] = next.waiting;
    if (oldest === undefined) {
      break;
    }
    next = { ...next, landed: [oldest, ...next.landed], waiting: rest, heroPlayed: true };
  }
  if (next.playing || next.waiting.length === 0) {
    return next;
  }
  const [draftId, ...rest] = next.waiting;
  if (draftId === undefined) {
    return next;
  }
  const mode: LandingMode = !next.heroPlayed && options.sorting ? "hero" : "fast";
  return { ...next, waiting: rest, playing: { draftId, mode }, heroPlayed: true };
}
