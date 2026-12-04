/**
 * Beat 4 "Læser" of the add flow's one stage (design system, "Revision 2026-12-03 · Ét flow"):
 * the stacks become rows in place and each row resolves where it stands as its read lands. Pure:
 * the choreographer (`stageChoreographer.ts`) decides when a read is on screen; this module says
 * what each row then shows and how many jerseys "Hæng N trøjer op" would hang.
 */
import type { JerseyCondition, JerseySize, KitType } from "@kit/domain";
import { markPath } from "@/catalog/side-mark";
import type { HapticToken } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { shortSeason } from "@/profile/profile-view-model";
import { jerseyQuestion } from "./bulkOverview";
import { uploadFailureRow } from "./captureOverview";
import { canSave, catalogSideId, hasCatalogSide } from "./captureSession";
import type { CaptureJerseyDraft, CaptureSessionState } from "./captureSessionTypes";
import type { StageTiming } from "./stageBeats";
import type { Landing, StageEvent } from "./stageChoreographer";
import type { FlowStep } from "./stageHeader";

/** Photos drawn on a row; the back one peeks out. */
const ROW_PHOTOS = 2;
/** Suggestions shown inline on a doubtful row (design lock: 2–3, none preselected). */
const SUGGESTIONS = 3;
/** The kit types offered after Vision's own guess. */
const COMMON_KIT_TYPES: readonly KitType[] = ["home", "away"];
/** All rows start moving within this, however many jerseys were found. */
const ROW_FLIGHTS_BUDGET_MS = 1200;

/**
 * - `reading`: the read has not landed on screen yet.
 * - `ready`: everything is known; the jersey can be hung up.
 * - `season` / `type`: the side is known, the season or kit type is doubtful.
 * - `details`: only size or condition is missing.
 * - `piles`: Vision was unsure the photos belong together.
 * - `unknown`: the read failed or found no side ("Ukendt trøje").
 */
export type StageRowState =
  | "reading"
  | "ready"
  | "season"
  | "type"
  | "details"
  | "piles"
  | "unknown";

export type StageRowOption = { id: string; label: string; short: string };

export type KitTypeOption = StageRowOption & { id: KitType };

export type StageRowSuggestions =
  | { kind: "season"; options: StageRowOption[] }
  | { kind: "type"; options: KitTypeOption[] };

/** One suggestion the Collector can tap, with what it answers. */
export type StageRowPick =
  | { kind: "season"; option: StageRowOption }
  | { kind: "type"; option: KitTypeOption };

export function suggestionPicks(suggestions: StageRowSuggestions | null): StageRowPick[] {
  if (!suggestions) {
    return [];
  }
  return suggestions.kind === "season"
    ? suggestions.options.map((option) => ({ kind: "season", option }))
    : suggestions.options.map((option) => ({ kind: "type", option }));
}

/** What a tap on the row's pill opens: the side picker, all seasons, size and condition, the pile check. */
export type StageRowAction = "side" | "season" | "details" | "piles";

/**
 * Where a row's pill answers its question. "Vælg hold" opens the club picker over the rows, and
 * the row then asks its season itself; Bekræft and its jersey index are not on this path.
 */
export type StageRowPlace =
  | { kind: "sidePicker" }
  | { kind: "route"; pathname: "/(capture)/check" | "/(capture)/piles" };

export function rowActionPlace(action: Exclude<StageRowAction, "details">): StageRowPlace {
  if (action === "season") {
    return { kind: "route", pathname: "/(capture)/check" };
  }
  if (action === "piles") {
    return { kind: "route", pathname: "/(capture)/piles" };
  }
  return { kind: "sidePicker" };
}

export type StageRow = {
  key: string;
  state: StageRowState;
  title: string;
  meta: string;
  /** The season as printed at the row's end ("11/12"), once known. */
  season: string | null;
  crest: { name: string; path: string | null } | null;
  suggestions: StageRowSuggestions | null;
  action: StageRowAction | null;
  /** Front photo first. */
  photoUris: string[];
  /** What the Collector has chosen, for the row that asks size and condition. */
  size: JerseySize | null;
  condition: JerseyCondition | null;
};

export type StageRowsView = {
  title: string;
  counter: string;
  step: FlowStep;
  rows: StageRow[];
  /** "N fotos uden trøje", to the sorting place. */
  loose: { title: string; caption: string; uris: string[] } | null;
  /** Photos that did not upload, with "Prøv igen". */
  failed: { title: string; caption: string; pill: string; uris: string[] } | null;
  /** The jerseys the tap hangs up, in the rows' order. */
  hang: { count: number; enabled: boolean; label: string; draftIds: string[] };
};

function sideOf(draft: CaptureJerseyDraft): string | null {
  return draft.clubLabel ?? draft.nationalTeamLabel;
}

function frontFirst(draft: CaptureJerseyDraft): string[] {
  const front = draft.photos.find((photo) => (photo.role ?? "front") === "front");
  const rest = draft.photos.filter((photo) => photo !== front);
  return [...(front ? [front] : []), ...rest].slice(0, ROW_PHOTOS).map((photo) => photo.uri);
}

/** Vision's guess first, then the seasons it offered for this side, at most three. */
function seasonOptions(draft: CaptureJerseyDraft): StageRowOption[] {
  const read = draft.identityRead;
  const guess = read?.suggestion?.suggestions;
  const offer = read?.seasonOffer;
  const offered =
    offer && offer.sideId === catalogSideId(draft)
      ? offer.seasons.map((season) => ({ id: season.seasonId, label: season.label }))
      : [];
  const all = [
    ...(guess?.seasonId && guess.seasonLabel
      ? [{ id: guess.seasonId, label: guess.seasonLabel }]
      : []),
    ...offered,
  ];
  const unique = all.filter((season, index) => all.findIndex((s) => s.id === season.id) === index);
  return unique
    .slice(0, SUGGESTIONS)
    .map((season) => ({ ...season, short: shortSeason(season.label) }));
}

function typeOptions(draft: CaptureJerseyDraft): KitTypeOption[] {
  const guess = draft.identityRead?.suggestion?.suggestions?.type;
  const types = [...(guess ? [guess] : []), ...COMMON_KIT_TYPES];
  return types
    .filter((type, index) => types.indexOf(type) === index)
    .slice(0, SUGGESTIONS)
    .map((type) => ({
      id: type,
      label: copy.labels.kitType[type],
      short: copy.labels.kitType[type],
    }));
}

function photoMeta(draft: CaptureJerseyDraft): string {
  return copy.capture.common.photoCount(draft.photos.length);
}

function resolvedRow(
  draft: CaptureJerseyDraft,
  base: Omit<StageRow, "state" | "title" | "meta">,
): StageRow {
  const side = sideOf(draft);
  const { rows } = copy.capture;
  if (!side || !hasCatalogSide(draft)) {
    return {
      ...base,
      state: "unknown",
      title: copy.capture.sorting.unknownJersey,
      meta: rows.chooseSideMeta(draft.photos.length),
      crest: null,
      action: "side",
    };
  }
  const player = [draft.playerName, draft.playerNumber].filter(Boolean).join(" ");
  const meta = [draft.seasonLabel, player || null, photoMeta(draft)].filter(Boolean).join(" · ");
  const crest = { name: side, path: markPath(draft) };
  const season = draft.seasonLabel ? shortSeason(draft.seasonLabel) : null;
  const question = jerseyQuestion(draft);
  if (question === "piles") {
    return { ...base, state: "piles", title: side, meta, season, crest, action: "piles" };
  }
  if (question === "season") {
    const options = seasonOptions(draft);
    return {
      ...base,
      state: "season",
      title: rows.whichSeason(side),
      meta,
      crest,
      season: null,
      suggestions: options.length > 0 ? { kind: "season", options } : null,
      action: "season",
    };
  }
  if (question === "type") {
    return {
      ...base,
      state: "type",
      title: rows.whichType(side),
      meta,
      crest,
      season,
      suggestions: { kind: "type", options: typeOptions(draft) },
    };
  }
  if (!canSave(draft)) {
    return { ...base, state: "details", title: side, meta, crest, season, action: "details" };
  }
  return { ...base, state: "ready", title: side, meta, crest, season };
}

function row(draft: CaptureJerseyDraft, landing: Landing<string> | undefined): StageRow {
  const base = {
    key: draft.id,
    season: null,
    crest: null,
    suggestions: null,
    action: null,
    photoUris: frontFirst(draft),
    size: draft.sizeSelected ? draft.size : null,
    condition: draft.conditionSelected ? draft.condition : null,
  };
  if (!landing) {
    return {
      ...base,
      state: "reading",
      title: copy.capture.sorting.readingJersey,
      meta: photoMeta(draft),
    };
  }
  return resolvedRow(draft, base);
}

/** The rows and what sits around them, in the stacks' order. A row resolves only once landed. */
export function stageRowsView(
  state: CaptureSessionState,
  {
    keys,
    landed,
    loose,
    failedUris,
  }: {
    /** The stacks, in the order they formed. */
    keys: readonly string[];
    /** Reads on screen, from the choreographer. */
    landed: readonly Landing<string>[];
    /** Photos Vision found no jersey for. */
    loose: readonly string[];
    /** Photos that did not upload and are still waiting. */
    failedUris: readonly string[];
  },
): StageRowsView {
  const byKey = new Map(landed.map((landing) => [landing.key, landing]));
  const drafts = keys.flatMap((key) => {
    const draft = state.drafts.find((entry) => entry.id === key);
    return draft && draft.photos.length > 0 ? [draft] : [];
  });
  const rows = drafts.map((draft) => row(draft, byKey.get(draft.id)));
  const read = rows.filter((entry) => entry.state !== "reading");
  const sides = new Set(read.flatMap((entry) => (entry.crest ? [entry.crest.name] : []))).size;

  // Every landed jersey that can be saved hangs; the unfinished ones stay as drafts (spec story
  // 11), so one jersey missing its size never holds back the rest.
  const ready = drafts.filter(
    (draft) =>
      byKey.has(draft.id) &&
      hasCatalogSide(draft) &&
      jerseyQuestion(draft) === null &&
      canSave(draft),
  );
  const failed = uploadFailureRow(failedUris.length, [...failedUris]);
  const text = copy.capture.rows;

  return {
    title: text.readingTitle,
    counter: text.readCounter(read.length, rows.length, sides),
    step: { beat: "reading", done: read.length, total: rows.length },
    rows,
    loose:
      loose.length > 0
        ? {
            title: copy.capture.common.photosWithoutJersey(loose.length),
            caption: text.looseCaption(loose.length),
            uris: [...loose],
          }
        : null,
    failed: failed
      ? { title: failed.title, caption: failed.caption, pill: failed.pill, uris: failed.thumbUris }
      : null,
    hang: {
      count: ready.length,
      enabled: ready.length > 0,
      label: ready.length > 0 ? copy.capture.bulk.hang(ready.length) : text.noneReady,
      draftIds: ready.map((draft) => draft.id),
    },
  };
}

/**
 * The backend's answers for the rows: a jersey whose read is over lands with its side, or as
 * "Ukendt trøje" when it found none. Jerseys still being read wait.
 */
export function rowEvents(
  drafts: readonly CaptureJerseyDraft[],
  {
    keys,
    reading,
    done,
  }: {
    keys: readonly string[];
    reading: ReadonlySet<string>;
    /** Nothing is being read any more. */
    done: boolean;
  },
): StageEvent<string>[] {
  const events = keys.flatMap((key): StageEvent<string>[] => {
    const draft = drafts.find((entry) => entry.id === key);
    if (!draft || reading.has(key)) {
      return [];
    }
    const side = sideOf(draft);
    return side ? [{ type: "answer", key, value: side }] : [{ type: "failed", key }];
  });
  return done ? [...events, { type: "done" }] : events;
}

/**
 * When each stack starts its move into its row, top row first, and how long one move takes.
 * Reduce motion moves nothing: the rows fade in at once.
 */
export function rowFlights(
  count: number,
  timing: StageTiming,
): { startAt: number[]; move: number; endsAt: number } {
  if (timing.reduced) {
    return {
      startAt: Array.from({ length: count }, () => 0),
      move: timing.fade,
      endsAt: timing.fade,
    };
  }
  const every = count > 1 ? Math.min(timing.stagger, ROW_FLIGHTS_BUDGET_MS / (count - 1)) : 0;
  const startAt = Array.from({ length: count }, (_, index) => Math.round(index * every));
  const last = startAt[startAt.length - 1] ?? 0;
  return { startAt, move: timing.fly, endsAt: count > 0 ? last + timing.fly : 0 };
}

/**
 * The haptic a tap on a suggestion plays: a selection tick for a season (design lock, "Haptics").
 * A kit type is not one of the flow's haptic moments.
 */
export function suggestionHaptic(pick: StageRowPick): HapticToken | null {
  return pick.kind === "season" ? "step" : null;
}
