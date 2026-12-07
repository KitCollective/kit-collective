/**
 * Beats 1–3 of the add flow's one stage (design system, "Revision 2026-12-03 · Ét flow"): what
 * each beat says, when its moves start and when it may end. Pure: time comes in as numbers, and
 * every duration comes from `theme.motion`. The choreographer (`stageChoreographer.ts`) meters the
 * backend's answers; this module times the stage's own moves.
 */
import type { HapticToken, Theme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import type { FlowStep } from "./stageHeader";

/** Beat 1 "Valgt", beat 2 "Gør klar", beat 3 while grouping runs, beat 3 once stacks form. */
export type StageBeat = "picked" | "prepare" | "finding" | "stacks";

/** Cards drawn flying onto the pile; the counter counts the rest. */
export const PICKED_CARDS = 12;
/** Cards drawn in one stack; a bigger stack shows its count. */
export const STACK_CARDS = 3;
/** All of beat 1's flights start within this, however many photos were picked. */
const PICKED_FLIGHTS_BUDGET_MS = 1800;
/** All of beat 3's flights start within this, however many jerseys were found. */
const STACK_FLIGHTS_BUDGET_MS = 2400;
/** The pile breathes on this loop (scale 1 → 1.015 → 1). */
const BREATH_CYCLE_MS = 2000;
/** After this long of grouping, one waiting line appears. */
const WAIT_LINE_AFTER_MS = 5000;

export type StageTiming = {
  /** The picked photos lift before they fly. */
  lift: number;
  /** One photo's flight, in a soft arc. */
  fly: number;
  /** A landed photo settles from 1.02. */
  settle: number;
  /** Between two flights. */
  stagger: number;
  /** A ready photo's tick, 0.9 → 1. */
  tick: number;
  /** Reduce motion: photos fade in place instead of moving. */
  fade: number;
  /** The breathing loop. */
  cycle: number;
  reduced: boolean;
};

export function stageTiming(
  motion: Pick<Theme["motion"], "reduced" | "duration" | "deck" | "pileToJersey">,
): StageTiming {
  return {
    lift: motion.deck.duration,
    fly: motion.pileToJersey.fastFly,
    settle: motion.duration.quick,
    stagger: motion.duration.quick,
    tick: motion.deck.duration,
    fade: motion.duration.quick,
    cycle: BREATH_CYCLE_MS,
    reduced: motion.reduced,
  };
}

/** Rest between flights: the lock's stagger, shrunk so `count` flights start within `budget`. */
function staggerFor(count: number, timing: StageTiming, budget: number): number {
  return count > 1 ? Math.min(timing.stagger, budget / (count - 1)) : 0;
}

export type PickedFlights = {
  /** How many photos are drawn as cards. */
  cards: number;
  /** When each card leaves for the pile, in ms from the beat's start. */
  flyAt: number[];
  /** When the last card has landed and settled. */
  endsAt: number;
};

/** Beat 1: the picked photos lift, then fly one by one onto the pile. */
export function pickedFlights(count: number, timing: StageTiming): PickedFlights {
  const cards = Math.min(Math.max(0, count), PICKED_CARDS);
  if (cards === 0) {
    return { cards: 0, flyAt: [], endsAt: 0 };
  }
  if (timing.reduced) {
    return { cards, flyAt: Array.from({ length: cards }, () => 0), endsAt: timing.fade };
  }
  const every = staggerFor(cards, timing, PICKED_FLIGHTS_BUDGET_MS);
  const flyAt = Array.from({ length: cards }, (_, index) =>
    Math.round(timing.lift + index * every),
  );
  const last = flyAt[flyAt.length - 1] ?? 0;
  return { cards, flyAt, endsAt: last + timing.fly + timing.settle };
}

/** Each card's resting place in the pile, so it looks laid by hand. */
const REST = [
  { x: 0, y: 0, rotate: -2 },
  { x: 3, y: -2, rotate: 4 },
  { x: -3, y: 1, rotate: -5 },
  { x: 2, y: 2, rotate: 2 },
  { x: -2, y: -1, rotate: 6 },
  { x: 4, y: 1, rotate: -3 },
] as const;

export function pileRest(
  index: number,
  { reduced = false }: { reduced?: boolean } = {},
): { x: number; y: number; rotate: number } {
  if (reduced) {
    return { x: 0, y: 0, rotate: 0 };
  }
  return { ...(REST[index % REST.length] ?? REST[0]) };
}

/**
 * When a loop that started at `loopStartedAt` may stop: at the end of the cycle it is in. No loop
 * (reduce motion, or none started) stops at once.
 */
export function cycleBoundaryAfter({
  loopStartedAt,
  cycleMs,
  now,
}: {
  loopStartedAt: number | null;
  cycleMs: number;
  now: number;
}): number {
  if (loopStartedAt === null) {
    return now;
  }
  const cycles = Math.max(0, Math.ceil((now - loopStartedAt) / cycleMs));
  return loopStartedAt + cycles * cycleMs;
}

export type StackFlight = { stack: number; photo: number; flyAt: number };

/**
 * Beat 3: the photos fly from the pile into one stack per jersey, stack by stack, then the photos
 * without a jersey onto a stack of their own. `stacks` holds each jersey's photo count.
 */
export function stackFlights(
  stacks: readonly number[],
  loose: number,
  timing: StageTiming,
): { flights: StackFlight[]; endsAt: number } {
  const counts = loose > 0 ? [...stacks, loose] : [...stacks];
  const drawn = counts.flatMap((photos, stack) =>
    Array.from({ length: Math.min(photos, STACK_CARDS) }, (_, photo) => ({ stack, photo })),
  );
  if (drawn.length === 0) {
    return { flights: [], endsAt: 0 };
  }
  if (timing.reduced) {
    return { flights: drawn.map((card) => ({ ...card, flyAt: 0 })), endsAt: timing.fade };
  }
  const every = staggerFor(drawn.length, timing, STACK_FLIGHTS_BUDGET_MS);
  const flights = drawn.map((card, index) => ({ ...card, flyAt: Math.round(index * every) }));
  const last = flights[flights.length - 1]?.flyAt ?? 0;
  return { flights, endsAt: last + timing.fly + timing.settle };
}

export function waitLineShown({
  findingSince,
  now,
}: {
  findingSince: number | null;
  now: number;
}): boolean {
  return findingSince !== null && now - findingSince >= WAIT_LINE_AFTER_MS;
}

/** The sheet during grouping asks condition, then size, then leaves. */
export type StageSheet = "condition" | "size" | "closed";

export function nextSheet(sheet: StageSheet, _event: "done" | "skip"): StageSheet {
  if (sheet === "condition") {
    return "size";
  }
  return "closed";
}

type StageCounts = {
  beat: StageBeat;
  /** Photos picked. */
  total: number;
  /** The metered count of this beat (photos on the pile, photos ready). */
  count: number;
  /** Jerseys found. */
  stacks: number;
  /** Photos without a jersey. */
  loose: number;
};

export function stageText({ beat, total, count, stacks }: StageCounts): {
  title: string;
  counter: string;
} {
  switch (beat) {
    case "picked":
      return {
        title: copy.capture.stage.picked(total),
        counter: copy.capture.stage.inPile(count, total),
      };
    case "prepare":
      return {
        title: copy.capture.prepare.title(total),
        counter: copy.capture.sorting.counter(count, total),
      };
    case "finding":
      return { title: copy.capture.sorting.findingTitle, counter: "" };
    case "stacks":
      return {
        title: copy.capture.sorting.findingTitle,
        counter: copy.capture.sorting.found(stacks),
      };
  }
}

/**
 * The rows' order: the order already shown, then stacks found later in the order they were found
 * (design lock, rule 4: "rows never reorder"). A row whose stack left the session keeps its place
 * (the view leaves it out), so nothing below it jumps. Unchanged, it returns `shown` itself.
 */
export function growOrder(shown: readonly string[], formed: readonly string[]): readonly string[] {
  const known = new Set(shown);
  const late = formed.filter((key, index) => !known.has(key) && formed.indexOf(key) === index);
  return late.length === 0 ? shown : [...shown, ...late];
}

/**
 * Beat 4's counter: while jerseys are still being found or read it says what is arriving
 * ("12 af 34 trøjer læst"); once everything is read, the jerseys and sides it came to.
 */
export function rowsCounter({
  read,
  total,
  sides,
  arriving,
}: {
  read: number;
  total: number;
  sides: number;
  arriving: boolean;
}): string {
  return arriving
    ? copy.capture.rows.readArriving(read, total)
    : copy.capture.rows.readCounter(read, total, sides);
}

/** Where beats 1–3 sit on the header's one bar. Beat 1 needs no data, so it starts at 0. */
export function stageFlowStep({
  beat,
  total,
  count,
  placed,
}: {
  beat: StageBeat;
  total: number;
  count: number;
  /** Photos that have reached their stack. */
  placed: number;
}): FlowStep {
  switch (beat) {
    case "picked":
      return { beat: "prepare", done: 0, total };
    case "prepare":
      return { beat: "prepare", done: count, total };
    case "finding":
      return { beat: "sorting", done: 0, total };
    case "stacks":
      return { beat: "sorting", done: placed, total };
  }
}

/**
 * The flow's haptics (design lock, "Haptics"): only what the Collector causes, plus the payoff.
 * The tap on "Sortér" plays with the lift; the season pick and the landing are decided in
 * `stage-rows-model.ts` and `stage-finale-model.ts`. Rows, stacks and the gather play none.
 */
export const STAGE_HAPTICS = { sort: "commit" } as const satisfies Record<string, HapticToken>;

/**
 * Beat 2: the top photo gets its tick and goes to the back, one at a time, when one more photo is
 * ready than has ticked. Under reduce motion the pile stands still and only the number changes.
 */
export function pileTickDue({
  ticks,
  cycled,
  ticking,
  cards,
  reduced,
}: {
  /** Photos counted ready so far. */
  ticks: number;
  /** Times the top photo has gone to the back. */
  cycled: number;
  /** A tick is playing. */
  ticking: boolean;
  /** Cards drawn on the pile. */
  cards: number;
  reduced: boolean;
}): boolean {
  return !reduced && cards > 0 && !ticking && ticks > cycled;
}
