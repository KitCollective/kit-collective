/** Hæng n trøjer op: saves the batch one jersey at a time, so one failure never loses the rest. */

export type HangUpResult = { saved: number; failed: number; offline: boolean };

export async function hangUpJerseys({
  draftIds,
  save,
}: {
  draftIds: readonly string[];
  save: (draftId: string) => Promise<{ status: string; offline?: boolean }>;
}): Promise<HangUpResult> {
  let saved = 0;
  for (const draftId of draftIds) {
    const outcome = await save(draftId);
    if (outcome.status === "error" && outcome.offline) {
      return { saved, failed: draftIds.length - saved, offline: true };
    }
    if (outcome.status === "overview-continue" || outcome.status === "saved") {
      saved += 1;
    }
  }
  return { saved, failed: draftIds.length - saved, offline: false };
}
