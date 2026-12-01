/** Hæng n trøjer op: saves the batch one jersey at a time, so one failure never loses the rest. */

export type SavedJersey = { draftId: string; jerseyId: string };

export type HangUpResult = { saved: SavedJersey[]; failedIds: string[]; offline: boolean };

export async function hangUpJerseys({
  draftIds,
  save,
}: {
  draftIds: readonly string[];
  /** `jerseyId` is null when the jersey did not get up; `offline` when no request left. */
  save: (draftId: string) => Promise<{ jerseyId: string | null; offline: boolean }>;
}): Promise<HangUpResult> {
  const saved: SavedJersey[] = [];
  const failedIds: string[] = [];
  for (const [index, draftId] of draftIds.entries()) {
    const outcome = await save(draftId);
    if (outcome.jerseyId) {
      saved.push({ draftId, jerseyId: outcome.jerseyId });
      continue;
    }
    if (outcome.offline) {
      return { saved, failedIds: [...failedIds, ...draftIds.slice(index)], offline: true };
    }
    failedIds.push(draftId);
  }
  return { saved, failedIds, offline: false };
}
