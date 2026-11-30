/** Tjek de usikre (board Bulk 4): three season buttons for a jersey whose season is open. Pure. */
import { shortSeason } from "@/profile/profile-view-model";
import { setDraftSeason, updateDraft } from "./captureSession";
import type { CaptureSessionState, DraftIdentityRead } from "./captureSessionTypes";

const CHOICES = 3;

export type SeasonChoiceOption = {
  id: string;
  label: string;
  /** As printed on the button: `23/24`. */
  short: string;
  suggested: boolean;
};

/**
 * Newest first, starting at Vision's guess and going back in time. Near the oldest season the
 * window slides up so there are still three; without a guess it is the three newest.
 */
export function seasonChoices(
  seasons: ReadonlyArray<{ id: string; label: string }>,
  suggestedId: string | null,
): SeasonChoiceOption[] {
  const newestFirst = [...seasons].sort((a, b) => b.label.localeCompare(a.label));
  const guess = newestFirst.findIndex((season) => season.id === suggestedId);
  const start = Math.max(0, Math.min(guess, newestFirst.length - CHOICES));
  return newestFirst.slice(start, start + CHOICES).map((season) => ({
    id: season.id,
    label: season.label,
    short: shortSeason(season.label),
    suggested: season.id === suggestedId,
  }));
}

/** The pending guess without its season; null once nothing about the jersey is left to ask. */
function withoutSeasonGuess(read: DraftIdentityRead): DraftIdentityRead {
  const job = read.suggestion;
  if (!job?.suggestions) {
    return read;
  }
  const { seasonId: _id, seasonLabel: _label, ...rest } = job.suggestions;
  const open = Boolean(rest.clubId || rest.nationalTeamId || rest.type);
  return { ...read, suggestion: open ? { ...job, suggestions: rest } : null };
}

export function answerDraftSeason(
  state: CaptureSessionState,
  draftId: string,
  season: { id: string; label: string },
): CaptureSessionState {
  const answered = setDraftSeason(state, draftId, season.id, season.label);
  return updateDraft(answered, draftId, (draft) =>
    draft.identityRead ? { ...draft, identityRead: withoutSeasonGuess(draft.identityRead) } : draft,
  );
}
