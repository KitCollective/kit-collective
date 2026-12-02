/** What the sorting place shows while Vision groups the photos (board Bulk 2). Pure. */
import { copy } from "@/locales";
import { hasCatalogSide } from "./captureSession";
import type { CaptureJerseyDraft, CaptureSessionState } from "./captureSessionTypes";
import { identityRunKey, isIdentityReadNeeded } from "./identityDraftQueue";

const PILE_PHOTOS = 2;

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
  /** Vision is reading the jersey and has not found its side yet. */
  reading: boolean;
  photoUris: string[];
};

function pile(draft: CaptureJerseyDraft, position: number, reading: boolean): SortingPile {
  const side = draft.clubLabel ?? draft.nationalTeamLabel;
  const player = [draft.playerName, draft.playerNumber].filter(Boolean).join(" ");
  const photos = copy.capture.common.photoCount(draft.photos.length);
  const seasonPending = reading && side !== null && draft.seasonLabel === null;
  return {
    draftId: draft.id,
    title:
      side ??
      (reading ? copy.capture.sorting.readingJersey : copy.capture.common.jerseyNumber(position)),
    meta: [player, photos].filter(Boolean).join(" · "),
    season: seasonPending ? copy.capture.sorting.findingSeason : draft.seasonLabel,
    seasonPending,
    crestName: side,
    reading: reading && side === null,
    photoUris: draft.photos.slice(0, PILE_PHOTOS).map((photo) => photo.uri),
  };
}

export type SortingView = {
  /** Stands still while Vision sorts. */
  title: string;
  /** "N trøjer fundet" under the progress while Vision sorts, once there is a pile. */
  found: string | null;
  counter: string;
  placed: number;
  total: number;
  /** In the order they formed. */
  piles: SortingPile[];
  /** The next photo Vision has not placed, while it is still sorting. */
  waitingUri: string | null;
};

export function sortingView(
  state: CaptureSessionState,
  {
    analyzing,
    reading = new Set(),
  }: {
    analyzing: boolean;
    /** Jerseys whose identity read has not landed yet. */
    reading?: ReadonlySet<string>;
  },
): SortingView {
  const piles = state.drafts
    .filter((draft) => draft.photos.length > 0)
    .map((draft, index) => pile(draft, index + 1, reading.has(draft.id)));
  const total = state.orderedUris.length;
  const placed = Math.max(0, total - state.unboundUris.length);
  const found = piles.length > 0 ? copy.capture.sorting.found(piles.length) : null;

  return {
    title: analyzing || !found ? copy.capture.sorting.sortingTitle(total) : found,
    found: analyzing ? found : null,
    counter: copy.capture.sorting.counter(placed, total),
    placed,
    total,
    piles,
    waitingUri: analyzing ? (state.unboundUris[0] ?? null) : null,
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
  input: { visionOn: boolean; settledKeys: ReadonlySet<string>; inFlightDraftId: string | null },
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
          (!hasCatalogSide(draft) || input.inFlightDraftId === draft.id),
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
