/** What the sorting place shows while Vision groups the photos (board Bulk 2). Pure. */
import { markPath } from "@/catalog/side-mark";
import { copy } from "@/locales";
import { hasCatalogSide } from "./captureSession";
import type { CaptureJerseyDraft, CaptureSessionState } from "./captureSessionTypes";
import { identityRunKey, isIdentityReadNeeded } from "./identityDraftQueue";

const PILE_PHOTOS = 2;
/** Photos drawn in the deck; the rest lie under them, out of sight. */
const DECK_PHOTOS = 6;

export type SortingPile = {
  draftId: string;
  title: string;
  /** Player · photo count. */
  meta: string;
  /** The season, or "Finder sæson" while it is on its way. */
  season: string | null;
  seasonPending: boolean;
  /** The club or national team, once the jersey has one. */
  crestName: string | null;
  /** Where the side's mark is served; null without a side. */
  crestPath: string | null;
  /** Vision is reading the jersey and has not found its side yet. */
  reading: boolean;
  /** What the Collector has to choose once the read is over: "Vælg hold" or "Vælg sæson". */
  asks: string | null;
  photoUris: string[];
};

function pile(draft: CaptureJerseyDraft, reading: boolean): SortingPile {
  const side = draft.clubLabel ?? draft.nationalTeamLabel;
  const player = [draft.playerName, draft.playerNumber].filter(Boolean).join(" ");
  const photos = copy.capture.common.photoCount(draft.photos.length);
  const seasonPending = reading && side !== null && draft.seasonLabel === null;
  const { sorting } = copy.capture;
  // Only what Vision (or the Collector) has delivered is shown; the rest is asked for.
  const asks = reading
    ? null
    : side === null
      ? sorting.chooseSide
      : draft.seasonLabel
        ? null
        : sorting.chooseSeason;
  return {
    draftId: draft.id,
    title: side ?? (reading ? sorting.readingJersey : sorting.unknownJersey),
    meta: [player, photos].filter(Boolean).join(" · "),
    season: seasonPending ? sorting.findingSeason : draft.seasonLabel,
    seasonPending,
    crestName: side,
    crestPath: markPath(draft),
    reading: reading && side === null,
    asks,
    photoUris: draft.photos.slice(0, PILE_PHOTOS).map((photo) => photo.uri),
  };
}

export type SortingView = {
  /** "Finder dine trøjer" until the first jersey has landed, then "N trøjer fundet". */
  title: string;
  /** Under the bar: "Bladrer i N fotos", "N fotos tilbage" or "Alle N fotos er sorteret". */
  line: string;
  counter: string;
  placed: number;
  total: number;
  /** The jerseys shown as rows, newest first. */
  piles: SortingPile[];
  /** The jersey on its way from the deck to the list. */
  landing: SortingPile | null;
  /** The photos not on a row yet, top of the deck first. Empty once sorting has ended. */
  deck: string[];
};

export function sortingView(
  state: CaptureSessionState,
  {
    analyzing,
    reading = new Set(),
    landed,
    playing = null,
  }: {
    analyzing: boolean;
    /** Jerseys whose identity read has not landed yet. */
    reading?: ReadonlySet<string>;
    /** Jerseys shown as rows, newest first (see `landingQueue`). All of them when left out. */
    landed?: readonly string[];
    playing?: string | null;
  },
): SortingView {
  const drafts = state.drafts.filter((draft) => draft.photos.length > 0);
  const byId = new Map(drafts.map((draft) => [draft.id, draft]));
  const rowIds = landed ?? drafts.map((draft) => draft.id).reverse();
  const rows = rowIds.flatMap((id) => {
    const draft = byId.get(id);
    return draft ? [draft] : [];
  });
  const onRows = new Set([...rows.map((draft) => draft.id), ...(playing ? [playing] : [])]);
  const waitingPhotos = drafts
    .filter((draft) => !onRows.has(draft.id))
    .flatMap((draft) => draft.photos.map((photo) => photo.uri));
  const landingDraft = playing ? byId.get(playing) : undefined;

  const total = state.orderedUris.length;
  const placed = Math.max(0, total - state.unboundUris.length);
  const { sorting } = copy.capture;
  const line =
    placed >= total
      ? sorting.allSorted(total)
      : placed === 0
        ? sorting.leafing(total)
        : sorting.photosLeft(total - placed);

  return {
    title: rows.length === 0 ? sorting.findingTitle : sorting.found(rows.length),
    line,
    counter: sorting.counter(placed, total),
    placed,
    total,
    piles: rows.map((draft) => pile(draft, reading.has(draft.id))),
    landing: landingDraft ? pile(landingDraft, reading.has(landingDraft.id)) : null,
    // Jerseys found but not yet landed stay in the deck after sorting, so the first jersey's
    // wait for its read never leaves the stage empty. Loose photos only count while Vision sorts.
    deck: [...(analyzing ? state.unboundUris : []), ...waitingPhotos].slice(0, DECK_PHOTOS),
  };
}

/**
 * Whether the overview leaves a jersey's identity read for later. A jersey with a club or
 * national team has its answer already; the pile that may still grow waits until it has stopped,
 * so it is read once, with all its photos. Every other placed pile is read while Vision sorts.
 */
export function identityReadWaits(draft: CaptureJerseyDraft, growingId: string | null): boolean {
  return hasCatalogSide(draft) || draft.id === growingId;
}

/**
 * The jerseys whose read has not landed yet: "Læser trøjen", or "Finder sæson" once the side is
 * in and the read is still finishing. A jersey named before its read is not waiting on one.
 */
export function sortingReadIds(
  drafts: readonly CaptureJerseyDraft[],
  input: {
    visionOn: boolean;
    settledKeys: ReadonlySet<string>;
    inFlightDraftIds: ReadonlySet<string>;
  },
): Set<string> {
  if (!input.visionOn) {
    return new Set();
  }
  return new Set(
    drafts
      .filter(
        (draft) =>
          isIdentityReadNeeded(draft) &&
          !input.settledKeys.has(identityRunKey(draft)) &&
          (!hasCatalogSide(draft) || input.inFlightDraftIds.has(draft.id)),
      )
      .map((draft) => draft.id),
  );
}

/**
 * The place is up while Vision sorts, and after that until the condition question is closed, so
 * the question is never pulled from under a finger. A session sorted earlier does not show it.
 */
export function sortingScreenShown(input: {
  analyzing: boolean;
  /** Vision sorted during this visit. */
  sortedHere: boolean;
  jerseyCount: number;
  questionClosed: boolean;
}): boolean {
  if (input.analyzing) {
    return true;
  }
  return input.sortedHere && input.jerseyCount > 0 && !input.questionClosed;
}

/** The words that close the question, or none while an answer waits for sorting to end. */
export function sortingCloseLabel(input: {
  analyzing: boolean;
  condition: number | null;
}): string | null {
  if (input.condition === null) {
    return copy.capture.sorting.skip;
  }
  return input.analyzing ? null : copy.capture.sorting.done;
}
