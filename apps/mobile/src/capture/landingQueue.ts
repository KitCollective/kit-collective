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
  /** Vision is still sorting or reading. Once it has ended, nothing gets the full moment. */
  sorting: boolean;
  /** Jerseys whose read has not landed. The full moment shows a read jersey, so it waits. */
  reading: ReadonlySet<string>;
  /** The first read took too long: the run goes on without its full moment. */
  heroWaitOver: boolean;
};

/** How long the first jersey may wait for its read before the run lands without the moment. */
export const HERO_WAIT_MS = 8000;

/**
 * Jerseys that may wait their turn; the oldest beyond this land at once. A fast landing takes
 * about a third of a second, so six is about two seconds of rows arriving one by one.
 */
export const LANDING_BACKLOG = 6;

/**
 * How many of the waiting jerseys land at once, oldest first, so that no more than the backlog
 * waits its turn. With reduce motion nothing waits. Shared with `stageChoreographer.ts`.
 */
export function backlogOverflow(waiting: number, reduced: boolean): number {
  return Math.max(0, waiting - (reduced ? 0 : LANDING_BACKLOG));
}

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

/** The full moment is still to come, and waits for a read jersey: nothing lands before it. */
export function waitsForHero(queue: LandingQueue, options: LandingOptions): boolean {
  return !queue.heroPlayed && options.sorting && !options.reduced && !options.heroWaitOver;
}

function advance(queue: LandingQueue, options: LandingOptions): LandingQueue {
  let next = queue;
  if (!next.playing && waitsForHero(next, options)) {
    // The prototype turns the first jersey into its card with crest, side and season, so the
    // moment goes to the first jersey Vision has read, and the rest wait behind it.
    const hero = next.waiting.find((id) => !options.reading.has(id));
    if (hero === undefined) {
      return next;
    }
    return {
      ...next,
      waiting: next.waiting.filter((id) => id !== hero),
      playing: { draftId: hero, mode: "hero" },
      heroPlayed: true,
    };
  }
  // A long queue would make the animation the wait itself: the oldest land at once. Not while
  // the first jersey has its moment: a row appearing behind the card would take the eye from it.
  const heroPlaying = next.playing?.mode === "hero";
  const overflow =
    heroPlaying && !options.reduced ? 0 : backlogOverflow(next.waiting.length, options.reduced);
  if (overflow > 0) {
    const atOnce = next.waiting.slice(0, overflow);
    next = {
      ...next,
      landed: [...atOnce.reverse(), ...next.landed],
      waiting: next.waiting.slice(overflow),
      heroPlayed: true,
    };
  }
  if (next.playing || next.waiting.length === 0) {
    return next;
  }
  const [draftId, ...rest] = next.waiting;
  if (draftId === undefined) {
    return next;
  }
  return { ...next, waiting: rest, playing: { draftId, mode: "fast" }, heroPlayed: true };
}
