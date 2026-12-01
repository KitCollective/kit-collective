/**
 * The batch of one Hæng op, across its retries (boards 15 and Bulk 6). It remembers each
 * jersey as it was, so a failed one can be named and the whole batch can be undone. Pure.
 */
import { copy } from "@/locales";
import type { CaptureJerseyDraft } from "./captureSessionTypes";
import type { HangUpResult } from "./hangUpJerseys";

export type HungJersey = { jerseyId: string; draft: CaptureJerseyDraft };

export type HangBatch = {
  hung: HungJersey[];
  failed: CaptureJerseyDraft[];
  /** The last run never reached the API. */
  offline: boolean;
};

/** Adds what a run did. `attempted` are the jerseys the run was asked to save. */
export function addRun(
  batch: HangBatch | null,
  attempted: readonly CaptureJerseyDraft[],
  result: HangUpResult,
): HangBatch {
  const jerseyIdOf = new Map(result.saved.map((entry) => [entry.draftId, entry.jerseyId]));
  const stillFailed = new Set(result.failedIds);
  const hung = attempted.flatMap((draft) => {
    const jerseyId = jerseyIdOf.get(draft.id);
    return jerseyId ? [{ jerseyId, draft }] : [];
  });
  // A failed jersey keeps its place; a jersey not tried this time stays as it was.
  const earlier = batch?.failed ?? [];
  const known = new Set(earlier.map((draft) => draft.id));
  return {
    hung: [...(batch?.hung ?? []), ...hung],
    failed: [
      ...earlier.filter((draft) => !jerseyIdOf.has(draft.id)),
      ...attempted.filter((draft) => stillFailed.has(draft.id) && !known.has(draft.id)),
    ],
    // A run that failed nothing says nothing about why the others are still waiting.
    offline: result.failedIds.length > 0 ? result.offline : (batch?.offline ?? false),
  };
}

export type BatchScreen = "overview" | "failed" | "hung";

export function batchScreen(batch: HangBatch | null): BatchScreen {
  if (batch && batch.failed.length > 0) {
    return "failed";
  }
  return batch && batch.hung.length > 0 ? "hung" : "overview";
}

/** Fortsæt: leave the failed ones in the overview and go on with what is saved. */
export function continueWithHung(batch: HangBatch): HangBatch | null {
  return batch.hung.length > 0 ? { ...batch, failed: [] } : null;
}

/** The photos a save sends: those with a role. */
function sentPhotos(draft: CaptureJerseyDraft) {
  return draft.photos.filter((photo) => photo.role !== null);
}

export type FailedUploadView = {
  title: string;
  caption: string;
  /** Every photo that did not get up; tapping one retries its jersey alone. */
  photos: Array<{ key: string; draftId: string; uri: string; label: string }>;
  retryLabel: string;
  continueLabel: string;
};

export function failedUploadView(batch: HangBatch): FailedUploadView {
  const text = copy.capture.uploadFailed;
  const photos = batch.failed.flatMap((draft, jersey) =>
    sentPhotos(draft).map((photo, index, all) => ({
      key: `${draft.id}:${photo.uri}`,
      draftId: draft.id,
      uri: photo.uri,
      label: text.retryPhotoLabel(jersey + 1, index + 1, all.length),
    })),
  );
  const saved = batch.hung.reduce((sum, entry) => sum + sentPhotos(entry.draft).length, 0);
  const reason = batch.offline ? text.offline : text.refused;
  return {
    title: text.title(photos.length),
    caption: saved > 0 ? `${reason} ${text.restSaved(saved)}` : reason,
    photos,
    retryLabel: text.retry(photos.length),
    continueLabel: saved > 0 ? text.continueWith(saved) : text.back,
  };
}

/** The rail holds this many; the count in the title says how many there are. */
export const HUNG_UP_MAX = 8;

export type HungUpView = {
  /** Set as lines of their own, as the welcome headline is: a wrapped print line gapes. */
  titleLines: string[];
  caption: string | null;
  jerseys: Array<{ key: string; uri: string; label: string }>;
  secondary: { kind: "more" | "rest"; label: string };
};

export function hungUpView(
  batch: HangBatch,
  { total, unfinished }: { total: number | null; unfinished: boolean },
): HungUpView {
  const text = copy.capture.hungUp;
  return {
    titleLines: text.titleLines(batch.hung.length),
    caption: total === null ? null : text.total(total),
    jerseys: batch.hung.slice(0, HUNG_UP_MAX).map(({ jerseyId, draft }, index) => {
      const front = draft.photos.find((photo) => photo.role === "front") ?? draft.photos[0];
      return {
        key: jerseyId,
        uri: front?.uri ?? "",
        label:
          [draft.clubLabel ?? draft.nationalTeamLabel, draft.seasonLabel]
            .filter(Boolean)
            .join(", ") || copy.capture.common.jerseyNumber(index + 1),
      };
    }),
    secondary: unfinished ? { kind: "rest", label: text.rest } : { kind: "more", label: text.more },
  };
}
