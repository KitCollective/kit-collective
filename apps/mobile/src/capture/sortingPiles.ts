/** What the sorting place shows while Vision groups the photos (board Bulk 2). Pure. */
import { copy } from "@/locales";
import type { CaptureJerseyDraft, CaptureSessionState } from "./captureSessionTypes";

const PILE_PHOTOS = 2;

export type SortingPile = {
  draftId: string;
  title: string;
  /** Player · photo count. */
  meta: string;
  season: string | null;
  /** The club or national team, once the jersey has one. */
  crestName: string | null;
  photoUris: string[];
};

function pile(draft: CaptureJerseyDraft, position: number): SortingPile {
  const side = draft.clubLabel ?? draft.nationalTeamLabel;
  const player = [draft.playerName, draft.playerNumber].filter(Boolean).join(" ");
  return {
    draftId: draft.id,
    title: side ?? copy.capture.common.jerseyNumber(position),
    meta: [player, copy.capture.common.photoCount(draft.photos.length)].filter(Boolean).join(" · "),
    season: draft.seasonLabel,
    crestName: side,
    photoUris: draft.photos.slice(0, PILE_PHOTOS).map((photo) => photo.uri),
  };
}

export type SortingView = {
  title: string;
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
  { analyzing }: { analyzing: boolean },
): SortingView {
  const piles = state.drafts
    .filter((draft) => draft.photos.length > 0)
    .map((draft, index) => pile(draft, index + 1));
  const total = state.orderedUris.length;
  const placed = Math.max(0, total - state.unboundUris.length);
  const found = analyzing ? copy.capture.sorting.foundSoFar : copy.capture.sorting.found;
  const title = piles.length === 0 ? copy.capture.sorting.sortingTitle(total) : found(piles.length);

  return {
    title,
    counter: copy.capture.sorting.counter(placed, total),
    placed,
    total,
    piles,
    waitingUri: analyzing ? (state.unboundUris[0] ?? null) : null,
  };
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
