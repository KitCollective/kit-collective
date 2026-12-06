/**
 * Beat 5 "Hængt op" of the add flow's one stage (design system, "Revision 2026-12-03 · Ét flow"):
 * the Collector's tap on "Hæng N trøjer op" saves the ready jerseys. Their photos gather into one
 * stack while the saves run, the stack fans out once the saves have answered, and the big number
 * counts up to the jerseys really saved. Pure: what the finale says, which jersey is the best
 * find, and when each of its moves starts. Every duration comes from `theme.motion`.
 */
import type { HapticToken, Theme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { jerseyQuestion } from "./bulkOverview";
import type { CaptureJerseyDraft, CaptureSessionState } from "./captureSessionTypes";
import type { HangBatch } from "./hangBatch";
import type { StageRowAction } from "./stage-rows-model";
import type { FlowStep } from "./stageHeader";

/** Cards drawn gathering into the stack; the number says how many there are. */
export const FINALE_CARDS = 8;
/** Cards the stack fans out into. */
export const FAN_CARDS = 3;
/** The big number counts up over about this long (design lock: ~0.7 s). */
const COUNT_UP_MS = 700;
/** All gather moves start within this, however many jerseys are hung. */
const GATHER_BUDGET_MS = 1200;

/** A jersey the tap hangs up, as the finale draws it. */
export type FinaleJersey = {
  key: string;
  /** Its front photo. */
  uri: string;
  side: string | null;
  seasonLabel: string | null;
  /** "Bendtner 11", when it has a print. */
  player: string | null;
};

function frontUri(draft: CaptureJerseyDraft): string {
  const photo = draft.photos.find((entry) => (entry.role ?? "front") === "front");
  return (photo ?? draft.photos[0])?.uri ?? "";
}

/** The jerseys `keys` names, in that order, as they are at the tap. */
export function finaleJerseys(state: CaptureSessionState, keys: readonly string[]): FinaleJersey[] {
  return keys.flatMap((key) => {
    const draft = state.drafts.find((entry) => entry.id === key);
    if (!draft) {
      return [];
    }
    const player = [draft.playerName, draft.playerNumber].filter(Boolean).join(" ");
    return [
      {
        key,
        uri: frontUri(draft),
        side: draft.clubLabel ?? draft.nationalTeamLabel,
        seasonLabel: draft.seasonLabel,
        player: player || null,
      },
    ];
  });
}

/** Where a tap on "N mangler · gør dem færdige" opens the first unfinished jersey. */
export type FinishTarget = { key: string; action: Exclude<StageRowAction, "details"> };

function finishAction(draft: CaptureJerseyDraft): FinishTarget["action"] {
  const question = jerseyQuestion(draft);
  if (question === "season") {
    return "season";
  }
  if (question === "piles") {
    return "piles";
  }
  // Side, kit type, size and condition are answered on Confirm.
  return "side";
}

/**
 * The jerseys the tap left as drafts: every jersey with photos that was not sent to be saved.
 * Read from the live session, so an answer given since counts.
 */
export function unfinishedJerseys(
  state: CaptureSessionState | null,
  sent: ReadonlySet<string>,
): { count: number; first: FinishTarget | null } {
  const left = (state?.drafts ?? []).filter(
    (draft) => draft.photos.length > 0 && !sent.has(draft.id),
  );
  const [first] = left;
  return {
    count: left.length,
    first: first ? { key: first.id, action: finishAction(first) } : null,
  };
}

/** The saves' answer, once every save of the latest run has answered. */
export type FinaleOutcome = { saved: string[]; failed: string[] };

export function finaleOutcome(batch: HangBatch | null, running: boolean): FinaleOutcome | null {
  if (running || !batch) {
    return null;
  }
  return {
    saved: batch.hung.map((entry) => entry.draft.id),
    failed: batch.failed.map((draft) => draft.id),
  };
}

/** The first year of a season label ("2011/12", "2011–12", "2011"); null without one. */
function startYear(label: string | null): number | null {
  const match = label?.match(/\d{4}/);
  return match ? Number(match[0]) : null;
}

export type BestFind = { key: string; heading: string; label: string; uri: string };

/**
 * The best find among the jerseys saved: the oldest known season, else a player print, else
 * none (spec, open decision "best find").
 */
export function bestFind(saved: readonly FinaleJersey[]): BestFind | null {
  const dated = saved
    .map((jersey) => ({ jersey, year: startYear(jersey.seasonLabel) }))
    .filter((entry): entry is { jersey: FinaleJersey; year: number } => entry.year !== null)
    .sort((a, b) => a.year - b.year);
  const oldest = dated[0]?.jersey;
  if (oldest) {
    return {
      key: oldest.key,
      heading: copy.capture.finale.oldest,
      label: [oldest.side, oldest.seasonLabel].filter(Boolean).join(" "),
      uri: oldest.uri,
    };
  }
  const printed = saved.find((jersey) => jersey.player !== null);
  if (printed) {
    return {
      key: printed.key,
      heading: copy.capture.finale.playerPrint,
      label: [printed.side, printed.player].filter(Boolean).join(" · "),
      uri: printed.uri,
    };
  }
  return null;
}

export type FinaleView = {
  title: string;
  counter: string;
  step: FlowStep;
  /** Null while the saves run. */
  big: { count: number; caption: string } | null;
  best: BestFind | null;
  /** The jerseys the fan shows, in the order they gathered. */
  fan: string[];
  /** Null while the saves run: the buttons arrive with the fan. */
  buttons: {
    see: string;
    rest: { label: string; target: FinishTarget } | null;
    failed: { label: string } | null;
    loose: { label: string } | null;
  } | null;
};

/** What the finale says, before and after the saves have answered. */
export function finaleView({
  jerseys,
  outcome,
  unfinished,
  loose,
}: {
  /** The jerseys sent to be saved, in the rows' order. */
  jerseys: readonly FinaleJersey[];
  outcome: FinaleOutcome | null;
  unfinished: { count: number; first: FinishTarget | null };
  /** Photos without a jersey, still in the session. */
  loose: number;
}): FinaleView {
  const text = copy.capture.finale;
  const step: FlowStep = { beat: "done", done: 1, total: 1 };
  if (!outcome) {
    return {
      title: text.hangingTitle,
      counter: text.saving(jerseys.length),
      step,
      big: null,
      best: null,
      fan: [],
      buttons: null,
    };
  }
  const savedKeys = new Set(outcome.saved);
  const saved = jerseys.filter((jersey) => savedKeys.has(jersey.key));
  const failed = outcome.failed.length;
  const sides = new Set(saved.flatMap((jersey) => (jersey.side ? [jersey.side] : []))).size;
  return {
    title: text.hungTitle(saved.length),
    counter: [
      text.inCollection(saved.length),
      unfinished.count > 0 ? text.missing(unfinished.count) : null,
      failed > 0 ? text.failed(failed) : null,
    ]
      .filter(Boolean)
      .join(" · "),
    step,
    big: { count: saved.length, caption: text.bigCaption(sides) },
    best: bestFind(saved),
    fan: saved.slice(0, FAN_CARDS).map((jersey) => jersey.key),
    buttons: {
      see: text.seeJerseys,
      rest:
        unfinished.count > 0 && unfinished.first
          ? { label: text.finishRest(unfinished.count), target: unfinished.first }
          : null,
      failed: failed > 0 ? { label: text.retryFailed(failed) } : null,
      loose: loose > 0 ? { label: copy.capture.common.photosWithoutJersey(loose) } : null,
    },
  };
}

export type FinaleTiming = {
  /** Each row's text fades out this long. */
  letGo: number;
  /** Rest between two rows letting go, bottom row first. */
  letGoStep: number;
  /** One photo's move into the stack, in an arc. */
  gather: number;
  /** Rest between two gather moves, shrunk so they all start within a budget. */
  gatherStagger: number;
  /** A landed photo settles from 1.02. */
  settle: number;
  /** The stack rests at least this long before it fans out. */
  hold: number;
  /** The fan: the flow's one spring with overshoot. */
  fan: { duration: number; dampingRatio: number };
  /** The buttons rise as the fan starts. */
  buttons: number;
  /** The big number arrives this long after the fan starts, and rises this long. */
  numberAfter: number;
  numberRise: number;
  /** The count-up to the jerseys really saved. */
  countUp: number;
  /** The best find rises after the count-up. */
  best: number;
  /** Reduce motion: fades and the counter only. */
  fade: number;
  reduced: boolean;
};

export function finaleTiming(
  motion: Pick<Theme["motion"], "reduced" | "duration" | "spring" | "pileToJersey">,
): FinaleTiming {
  return {
    letGo: motion.duration.quick,
    letGoStep: motion.reduced ? 0 : motion.duration.press,
    gather: motion.pileToJersey.gather,
    gatherStagger: motion.duration.quick,
    settle: motion.duration.quick,
    hold: motion.reduced ? 0 : motion.duration.slow,
    fan: motion.spring.release,
    buttons: motion.duration.base,
    numberAfter: motion.reduced ? 0 : motion.duration.quick,
    numberRise: motion.pileToJersey.fly,
    countUp: COUNT_UP_MS,
    best: motion.pileToJersey.fly,
    fade: motion.duration.quick,
    reduced: motion.reduced,
  };
}

export type FinalePlan = {
  /** When each row starts letting go, in the rows' order (the bottom row first). */
  letGoAt: number[];
  /** When the rows have let go. */
  letGoEnds: number;
  /** When each drawn card starts its move into the stack. */
  gatherAt: number[];
  /** When the last card has landed and settled. */
  gatherEnds: number;
  /** The fan starts no earlier than this; it also waits for the saves. */
  fanFrom: number;
};

/** Beat 5's moves up to the fan, in ms from the tap. `rows` counts every row on screen. */
export function finalePlan(rows: number, cards: number, timing: FinaleTiming): FinalePlan {
  const letGoAt = Array.from({ length: rows }, (_, index) => (rows - 1 - index) * timing.letGoStep);
  const letGoEnds = rows > 0 ? (rows - 1) * timing.letGoStep + timing.letGo : 0;
  if (timing.reduced) {
    return { letGoAt, letGoEnds, gatherAt: Array(cards).fill(0), gatherEnds: 0, fanFrom: 0 };
  }
  const every = cards > 1 ? Math.min(timing.gatherStagger, GATHER_BUDGET_MS / (cards - 1)) : 0;
  // The cards leave as their rows' text starts to go: top row first.
  const gatherAt = Array.from({ length: cards }, (_, index) => Math.round(index * every));
  const last = gatherAt[gatherAt.length - 1] ?? 0;
  const gatherEnds = cards > 0 ? last + timing.gather + timing.settle : 0;
  return {
    letGoAt,
    letGoEnds,
    gatherAt,
    gatherEnds,
    fanFrom: Math.max(gatherEnds, letGoEnds) + timing.hold,
  };
}

/**
 * The big number `elapsed` ms into its count-up from `from` to `to`: ease-out, whole numbers,
 * never past `to` and never back.
 */
export function countUp(elapsed: number, from: number, to: number, duration: number): number {
  if (duration <= 0 || elapsed >= duration || to <= from) {
    return Math.max(from, to);
  }
  const share = Math.max(0, elapsed) / duration;
  const eased = 1 - (1 - share) ** 3;
  return Math.min(to, from + Math.round(eased * (to - from)));
}

/**
 * The fan: the hero in the middle, two cards out to the sides, tilted and a little smaller. Sizes
 * follow the prototype (v7) on its 390 pt screen: the hero is 118 wide, the side cards' centres sit
 * 113 out and 11 lower; so the fan scales with the screen and never runs off its edges.
 */
const FAN_TILT = 14;
const FAN_SIDE_SCALE = 0.88;
const HERO_SHARE = 118 / 390;
const SIDE_SHARE = 113 / 390;
const SIDE_DROP = 11 / 154;

/** The finale card's width on a screen `screenWidth` wide: the size token, narrowed to fit. */
export function finaleCard(tokenWidth: number, screenWidth: number): number {
  return Math.min(tokenWidth, Math.round(screenWidth * HERO_SHARE));
}

/** Where fan position `index` rests, from the stack's centre. */
export function fanRest(index: number, cardHeight: number, screenWidth: number) {
  if (index === 0) {
    return { x: 0, y: 0, rotate: 0, scale: 1 };
  }
  const side = index === 1 ? -1 : 1;
  return {
    x: side * Math.round(screenWidth * SIDE_SHARE),
    y: cardHeight * SIDE_DROP,
    rotate: side * FAN_TILT,
    scale: FAN_SIDE_SCALE,
  };
}

/**
 * The haptic the big number plays when it lands on the jerseys saved: success, or error when none
 * got up (design lock, "Haptics"). Once per number: `landed` is the number it last played for, so a
 * skip to the end after the landing stays quiet, and a retry that hangs more plays again.
 */
export function landingHaptic({
  saved,
  landed,
}: {
  saved: number;
  landed: number | null;
}): HapticToken | null {
  if (landed === saved) {
    return null;
  }
  return saved > 0 ? "success" : "error";
}
