/**
 * The choreographer between Vision's backend and the add flow's one stage (design system,
 * "Revision 2026-12-03 · Ét flow", Choreographer). Pure: time comes in as `now`, no timers.
 *
 * The backend fills a queue at its own pace (prepare in batches, grouping and reads seen on 2 s
 * polls); the screen empties it at a metered pace. One `Beat` holds one beat of the stage:
 * - answers land one at a time, a floor apart, and failures land as unknown jerseys in the
 *   same queue;
 * - the counter follows the real count one step at a time and never goes backwards;
 * - the floor shrinks with volume, so the screen never holds back what Vision has found;
 * - beyond `LANDING_BACKLOG` waiting answers, the oldest land at once (as in `landingQueue.ts`);
 * - the beat may end when its minimum time on screen has passed, its loop has reached a cycle
 *   boundary, and either the backend is done and everything has landed and been counted, or the
 *   next beat has enough to show (rule 4, "Revision 2026-12-04 · upload først, løbende trøjer").
 *   What still waits then lands through the next beat's queue.
 *
 * The screen feeds backend news to `receive`, calls `tick` when `nextChangeAt` comes due, renders
 * `landed` and `count`, and starts the next beat at `beatEndsAt`.
 */

import { backlogOverflow } from "@/capture/landingQueue";

export type BeatPace = {
  /** The longest rest between two landings or two counter steps, in ms. */
  floorMs: number;
  /** The most the whole beat's landings or count may take on screen, in ms; the floor shrinks to fit it. */
  budgetMs: number;
  /** The beat stays at least this long, even when the backend was faster. */
  minOnScreenMs: number;
  /** The beat's loop (the breathing pile), which ends only at the end of a cycle. */
  cycleMs: number | null;
};

/**
 * The paces of the stage's metered beats, from the design lock and prototype v8 (the prototype's
 * "calm" tempo). Beat 1 needs no backend; beat 5 waits for the saves.
 */
export const STAGE_PACE = {
  /** Beat 2, "Gør klar": photos counted ready while the pile breathes (2 s loop), ~8 s at most. */
  prepare: { floorMs: 500, budgetMs: 8000, minOnScreenMs: 0, cycleMs: 2000 },
  /** Beat 3: stacks are named as their jerseys are read. */
  stacks: { floorMs: 300, budgetMs: 6000, minOnScreenMs: 1760, cycleMs: null },
  /** Beat 4, "Læser": rows resolve where they stand. */
  rows: { floorMs: 450, budgetMs: 6000, minOnScreenMs: 0, cycleMs: null },
} as const satisfies Record<string, BeatPace>;

/**
 * Beat 4 starts once this many jerseys are read (design lock, rule 4; "two or three", the lock
 * takes 3). Tune after the device test.
 */
export const READ_HANDOVER = 3;

/**
 * Whether beat 4 has enough to show: 3 jerseys read, or every jersey once no more will be found.
 * `read` counts reads that are over, answered or failed ("Ukendt trøje" is a row too).
 */
export function rowsHaveEnough({
  read,
  total,
  final,
}: {
  read: number;
  /** Jerseys found so far. */
  total: number;
  /** Grouping is over: no more jerseys will be found. */
  final: boolean;
}): boolean {
  return read >= READ_HANDOVER || (final && read >= total);
}

/**
 * The counter text is set from JS: faster than this it would only cost frames. Below it the
 * counter steps by more than one, still evenly.
 */
const MIN_STEP_MS = 50;

/** What the backend reports. */
export type StageEvent<T> =
  /** A jersey (or stack) was read. */
  | { type: "answer"; key: string; value: T }
  /** A read failed or timed out: it lands as an unknown jersey ("Ukendt trøje"). */
  | { type: "failed"; key: string }
  /** How many are done so far, for steps that report a count (photos prepared). */
  | { type: "progress"; count: number }
  /** The backend step behind this beat has finished. */
  | { type: "done" }
  /** The next beat has enough to show (first stacks formed, 3 jerseys read): hand over early. */
  | { type: "enough" };

/** An answer on screen, and when it landed. */
export type Landing<T> =
  | { key: string; outcome: "read"; value: T; at: number }
  | { key: string; outcome: "unknown"; at: number };

type Pending<T> =
  | { key: string; outcome: "read"; value: T; arrivedAt: number }
  | { key: string; outcome: "unknown"; arrivedAt: number };

type Clock<T> = {
  pace: BeatPace;
  reduced: boolean;
  startedAt: number;
  loopStartedAt: number;
  expected: number;
  queue: readonly Pending<T>[];
  progress: number;
  lastLandAt: number | null;
  lastStepAt: number | null;
  /** When the counter last fell behind its target. */
  behindSince: number;
  doneAt: number | null;
  /** When the next beat first had enough to show. */
  enoughAt: number | null;
};

export type Beat<T> = Readonly<{
  /** Answers on screen, in the order they landed. New answers only add below. */
  landed: readonly Landing<T>[];
  /** Answers that have arrived and wait for their turn. */
  waiting: number;
  /** The metered number on screen ("x af N"). */
  count: number;
  /** N: what the beat expects, grown by later waves. */
  total: number;
  /** Internal; read through the functions below. */
  clock: Clock<T>;
}>;

export type BeatOptions = {
  /** How many the beat expects (photos picked, jerseys found). */
  total: number;
  /** Reduce motion: answers land at once and no loop runs; the counter still counts. */
  reduced?: boolean;
  /** The loop started in an earlier beat and carries on here; it ends on its own cycle. */
  loopStartedAt?: number;
};

export function beginBeat<T>(pace: BeatPace, now: number, options: BeatOptions): Beat<T> {
  return {
    landed: [],
    waiting: 0,
    count: 0,
    total: Math.max(0, options.total),
    clock: {
      pace,
      reduced: options.reduced ?? false,
      startedAt: now,
      loopStartedAt: options.loopStartedAt ?? now,
      expected: Math.max(0, options.total),
      queue: [],
      progress: 0,
      lastLandAt: null,
      lastStepAt: null,
      behindSince: now,
      doneAt: null,
      enoughAt: null,
    },
  };
}

/** Backend news at `now`. Anything already due lands first, so nothing jumps the queue. */
export function receive<T>(
  beat: Beat<T>,
  events: StageEvent<T> | readonly StageEvent<T>[],
  now: number,
): Beat<T> {
  let next = tick(beat, now);
  for (const event of Array.isArray(events) ? events : [events]) {
    next = apply(next, event, now);
  }
  next = landBacklog(next, now);
  return tick(next, now);
}

/** Moves the beat on to `now`: everything due lands and the counter steps, at its own times. */
export function tick<T>(beat: Beat<T>, now: number): Beat<T> {
  let next = beat;
  for (;;) {
    const land = landingDueAt(next);
    const step = stepDueAt(next);
    if (land !== null && land <= now && (step === null || land <= step)) {
      next = landHead(next, land);
    } else if (step !== null && step <= now) {
      next = countStep(next, step);
    } else {
      return next;
    }
  }
}

/** When the next landing or counter step is due, or null when nothing is scheduled. */
export function nextChangeAt<T>(beat: Beat<T>): number | null {
  const times = [landingDueAt(beat), stepDueAt(beat)].filter((at): at is number => at !== null);
  return times.length > 0 ? Math.min(...times) : null;
}

/**
 * When the beat may hand over to the next one, or null while it must not yet: the backend is
 * still working (or answers still wait to land or be counted) and the next beat has nothing yet.
 */
export function beatEndsAt<T>(beat: Beat<T>): number | null {
  const { clock } = beat;
  const finished =
    clock.doneAt !== null && clock.queue.length === 0 && beat.count >= target(beat)
      ? Math.max(clock.doneAt, clock.lastLandAt ?? clock.doneAt, clock.lastStepAt ?? clock.doneAt)
      : null;
  const ready = [finished, clock.enoughAt].filter((at): at is number => at !== null);
  if (ready.length === 0) {
    return null;
  }
  const earliest = Math.max(clock.startedAt + clock.pace.minOnScreenMs, Math.min(...ready));
  const cycle = clock.pace.cycleMs;
  if (cycle === null || clock.reduced) {
    return earliest;
  }
  const cycles = Math.max(0, Math.ceil((earliest - clock.loopStartedAt) / cycle));
  return clock.loopStartedAt + cycles * cycle;
}

function apply<T>(beat: Beat<T>, event: StageEvent<T>, now: number): Beat<T> {
  const { clock } = beat;
  switch (event.type) {
    case "answer":
    case "failed": {
      const known =
        beat.landed.some((landing) => landing.key === event.key) ||
        clock.queue.some((pending) => pending.key === event.key);
      if (known) {
        return beat;
      }
      const pending: Pending<T> =
        event.type === "answer"
          ? { key: event.key, outcome: "read", value: event.value, arrivedAt: now }
          : { key: event.key, outcome: "unknown", arrivedAt: now };
      return withClock(beat, { ...clock, queue: [...clock.queue, pending] }, now);
    }
    case "progress":
      return withClock(beat, { ...clock, progress: Math.max(clock.progress, event.count) }, now);
    case "done":
      return clock.doneAt === null ? withClock(beat, { ...clock, doneAt: now }, now) : beat;
    case "enough":
      return clock.enoughAt === null ? withClock(beat, { ...clock, enoughAt: now }, now) : beat;
  }
}

/** A long queue would make the animation the wait itself: the oldest land at once. */
function landBacklog<T>(beat: Beat<T>, now: number): Beat<T> {
  const overflow = backlogOverflow(beat.clock.queue.length, beat.clock.reduced);
  let next = beat;
  for (let landed = 0; landed < overflow; landed += 1) {
    next = landHead(next, now);
  }
  return next;
}

function landingDueAt<T>(beat: Beat<T>): number | null {
  const { clock } = beat;
  const head = clock.queue[0];
  if (head === undefined) {
    return null;
  }
  if (clock.lastLandAt === null) {
    return head.arrivedAt;
  }
  return Math.max(head.arrivedAt, clock.lastLandAt + pacing(beat).landEveryMs);
}

function stepDueAt<T>(beat: Beat<T>): number | null {
  const { clock } = beat;
  if (beat.count >= target(beat)) {
    return null;
  }
  if (clock.lastStepAt === null) {
    return clock.behindSince;
  }
  return Math.max(clock.behindSince, clock.lastStepAt + pacing(beat).stepEveryMs);
}

function landHead<T>(beat: Beat<T>, at: number): Beat<T> {
  const [head, ...rest] = beat.clock.queue;
  if (head === undefined) {
    return beat;
  }
  const landing: Landing<T> =
    head.outcome === "read"
      ? { key: head.key, outcome: "read", value: head.value, at }
      : { key: head.key, outcome: "unknown", at };
  return withClock(
    { ...beat, landed: [...beat.landed, landing] },
    { ...beat.clock, queue: rest, lastLandAt: at },
    at,
  );
}

function countStep<T>(beat: Beat<T>, at: number): Beat<T> {
  const count = Math.min(target(beat), beat.count + pacing(beat).stepSize);
  return { ...beat, count, clock: { ...beat.clock, lastStepAt: at } };
}

/** Rebuilds the derived fields after the clock changed at `at`. */
function withClock<T>(beat: Beat<T>, clock: Clock<T>, at: number): Beat<T> {
  const wasCaughtUp = beat.count >= target(beat);
  const next: Beat<T> = {
    ...beat,
    clock,
    waiting: clock.queue.length,
    total: Math.max(clock.expected, beat.landed.length + clock.queue.length),
  };
  if (wasCaughtUp && next.count < target(next)) {
    return { ...next, clock: { ...clock, behindSince: at } };
  }
  return next;
}

/** What the counter counts toward: the real count, never past the total. */
function target<T>(beat: Beat<T>): number {
  return Math.min(beat.total, Math.max(beat.clock.progress, beat.landed.length));
}

/**
 * The floor shrinks with volume: per step = min(floor, budget ÷ total), so many photos take no
 * longer than the budget on screen.
 */
function pacing<T>(beat: Beat<T>): { landEveryMs: number; stepEveryMs: number; stepSize: number } {
  const { floorMs, budgetMs } = beat.clock.pace;
  const every = Math.min(floorMs, budgetMs / Math.max(1, beat.total));
  const stepSize = every >= MIN_STEP_MS ? 1 : Math.ceil(MIN_STEP_MS / every);
  return { landEveryMs: every, stepEveryMs: every * stepSize, stepSize };
}
