/** What the sorting place shows while Vision groups the photos (board Bulk 2). Pure. */
import { plural } from "./captureOverview";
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
    title: side ?? `Trøje ${position}`,
    meta: [player, plural(draft.photos.length, "foto", "fotos")].filter(Boolean).join(" · "),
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
  const found = plural(piles.length, "trøje", "trøjer");
  const title =
    piles.length === 0
      ? `Sorterer ${plural(total, "foto", "fotos")}`
      : `${found} ${analyzing ? "indtil nu" : "fundet"}`;

  return {
    title,
    counter: `${placed} af ${total}`,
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
}): "Spring over" | "Færdig" | null {
  if (input.condition === null) {
    return "Spring over";
  }
  return input.analyzing ? null : "Færdig";
}
