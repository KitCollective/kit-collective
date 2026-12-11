import type { CatalogPickerItem, CollectionJersey, VisionJobResponse } from "@kit/api-contract";
import { resolveVisionSaveAction } from "@kit/api-contract";
import type { PhotoRole } from "@kit/domain";
import { saveUserJersey } from "@/api/collection";
import { fetchVisionJob, logVisionAction } from "@/api/vision";
import { advanceBulkSessionAfterSave } from "@/capture/bulkSaveAdvance";
import { clearPersistedCaptureSession } from "@/capture/captureFlow";
import { hasCatalogSide } from "@/capture/captureSession";
import type {
  CaptureBranch,
  CaptureJerseyDraft,
  CaptureSessionState,
} from "@/capture/captureSessionTypes";
import { isNetworkFailure } from "@/capture/offline";
import { readPreparedPhotoBase64 } from "@/capture/photoBytes";
import { getSaveBlockMessage } from "@/capture/saveBlockMessage";
import { scheduleOriginalPhotoUploads } from "@/capture/uploadPhotoOriginal";
import { stickySize } from "@/prefs/stickySizeStore";
import { markJerseySaved } from "@/session/addSession";

export type ConfirmSaveOutcome =
  | { status: "blocked"; message: string }
  | { status: "missing-auth" }
  | { status: "bulk-continue" }
  /** Saved from the bulk overview: `remaining` jerseys are still unsaved. */
  | { status: "overview-continue"; remaining: number; jerseyId: string }
  | {
      status: "saved";
      club: CatalogPickerItem | null;
      seasonLabel: string | null;
      jersey: CollectionJersey;
    }
  /** `offline`: the request never reached the API. */
  | { status: "error"; offline?: boolean };

type SavedSelection = Omit<Parameters<typeof resolveVisionSaveAction>[0], "status" | "suggestions">;

async function logVisionSave(
  accessToken: string,
  jobId: string,
  selected: SavedSelection,
  userJerseyId: string,
): Promise<void> {
  try {
    const job: VisionJobResponse = await fetchVisionJob(accessToken, jobId);
    const resolved = resolveVisionSaveAction({
      status: job.status,
      suggestions: job.suggestions,
      ...selected,
    });
    await logVisionAction(accessToken, {
      jobId,
      action: resolved.action,
      userJerseyId,
      clubId: resolved.clubId,
      seasonId: resolved.seasonId,
      type: resolved.type,
    });
  } catch {
    // The log is best effort; the jersey is already saved.
  }
}

export async function saveConfirmJersey(input: {
  draft: CaptureJerseyDraft;
  sessionId: string;
  accessToken: string | null;
  visionJobId: string | null;
  selectedSeasonLabel: string | null;
  branch: CaptureBranch;
  mutate: (
    updater: (current: CaptureSessionState) => CaptureSessionState,
  ) => CaptureSessionState | null;
}): Promise<ConfirmSaveOutcome> {
  const block = getSaveBlockMessage(input.draft);
  if (block) {
    return { status: "blocked", message: block };
  }

  if (
    !input.accessToken ||
    !hasCatalogSide(input.draft) ||
    !input.draft.seasonId ||
    !input.draft.kitType ||
    !input.draft.size ||
    !input.draft.condition
  ) {
    return { status: "missing-auth" };
  }

  try {
    const photoPayload = await Promise.all(
      input.draft.photos
        .filter((photo): photo is typeof photo & { role: PhotoRole } => photo.role !== null)
        .map(async (photo) => ({
          role: photo.role,
          source: photo.source,
          contentBase64: await readPreparedPhotoBase64(photo.uri, photo.role, "display"),
        })),
    );

    const response = await saveUserJersey(input.accessToken, {
      draftId: input.draft.id,
      ...(input.draft.clubId
        ? { clubId: input.draft.clubId }
        : { nationalTeamId: input.draft.nationalTeamId! }),
      seasonId: input.draft.seasonId,
      catalogKitId: null,
      type: input.draft.kitType,
      size: input.draft.size,
      condition: input.draft.condition,
      playerId: input.draft.playerId ?? undefined,
      patchIds: input.draft.badgeId ? [input.draft.badgeId] : undefined,
      visionJobId: input.visionJobId ?? undefined,
      photos: photoPayload,
    });

    scheduleOriginalPhotoUploads(
      input.accessToken,
      input.draft.photos
        .filter((photo): photo is typeof photo & { role: PhotoRole } => photo.role !== null)
        .map((photo, index) => ({
          id: response.jersey.photos[index]?.id ?? "",
          uri: photo.uri,
          role: photo.role,
        }))
        .filter((entry) => entry.id.length > 0),
    );

    const jobIdForLog = response.visionJobId ?? input.visionJobId;
    if (jobIdForLog) {
      // Not awaited: the jersey is saved, and a slow or failing Vision log must not hold the
      // Saved sheet or the next jersey of a hang-up (ENG-34).
      void logVisionSave(
        input.accessToken,
        jobIdForLog,
        {
          selectedClubId: input.draft.clubId ?? undefined,
          selectedNationalTeamId: input.draft.nationalTeamId ?? undefined,
          selectedSeasonId: input.draft.seasonId,
          selectedKitType: input.draft.kitType,
        },
        response.jersey.id,
      );
    }

    markJerseySaved();
    // Size is a sticky default (lock: Confirm and Save, Revision 2026-10-09). Condition is not.
    if (input.draft.size) {
      stickySize.remember(input.draft.size);
    }

    const savedClub = input.draft.clubLabel
      ? { id: input.draft.clubId!, label: input.draft.clubLabel }
      : input.draft.nationalTeamLabel && input.draft.nationalTeamId
        ? { id: input.draft.nationalTeamId, label: input.draft.nationalTeamLabel }
        : null;

    const savedSeasonLabel = response.jersey.seasonLabel ?? input.selectedSeasonLabel;

    if (input.branch === "bulk") {
      const advance = advanceBulkSessionAfterSave({
        draft: input.draft,
        stickySize: stickySize.get(),
        mutate: input.mutate,
      });

      if (advance.status === "session-done") {
        clearPersistedCaptureSession(input.sessionId);
        return {
          status: "saved",
          club: savedClub,
          seasonLabel: savedSeasonLabel,
          jersey: response.jersey,
        };
      }
      return advance.status === "overview-continue"
        ? { ...advance, jerseyId: response.jersey.id }
        : advance;
    }

    clearPersistedCaptureSession(input.sessionId);
    return {
      status: "saved",
      club: savedClub,
      seasonLabel: savedSeasonLabel,
      jersey: response.jersey,
    };
  } catch (error) {
    return { status: "error", offline: isNetworkFailure(error) };
  }
}
