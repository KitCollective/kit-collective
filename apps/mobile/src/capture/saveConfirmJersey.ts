import type { CatalogPickerItem, CollectionJersey, VisionJobResponse } from "@kit/api-contract";
import { resolveVisionSaveAction } from "@kit/api-contract";
import type { JerseySize, PhotoRole } from "@kit/domain";
import { advanceBulkSessionAfterSave } from "./bulkSaveAdvance";
import { hasCatalogSide } from "./captureSession";
import type { CaptureBranch, CaptureJerseyDraft, CaptureSessionState } from "./captureSessionTypes";
import { isNetworkFailure } from "./offline";
import { getSaveBlockMessage } from "./saveBlockMessage";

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

/** What a save reaches outside the draft: the API, the photo files, and the app's own stores. */
export type SaveJerseyPorts = {
  saveUserJersey: typeof import("@/api/collection").saveUserJersey;
  fetchVisionJob: typeof import("@/api/vision").fetchVisionJob;
  logVisionAction: typeof import("@/api/vision").logVisionAction;
  readDisplayPhoto: (uri: string, role: PhotoRole) => Promise<string>;
  scheduleOriginalPhotoUploads: typeof import("./uploadPhotoOriginal").scheduleOriginalPhotoUploads;
  clearPersistedCaptureSession: (sessionId: string) => void;
  markJerseySaved: () => void;
  stickySize: { remember: (size: JerseySize) => void; get: () => JerseySize | null };
};

type SaveJerseyInput = {
  draft: CaptureJerseyDraft;
  sessionId: string;
  accessToken: string | null;
  visionJobId: string | null;
  selectedSeasonLabel: string | null;
  branch: CaptureBranch;
  mutate: (
    updater: (current: CaptureSessionState) => CaptureSessionState,
  ) => CaptureSessionState | null;
};

type SavedSelection = Omit<Parameters<typeof resolveVisionSaveAction>[0], "status" | "suggestions">;

async function logVisionSave(
  ports: SaveJerseyPorts,
  accessToken: string,
  jobId: string,
  selected: SavedSelection,
  userJerseyId: string,
): Promise<void> {
  try {
    const job: VisionJobResponse = await ports.fetchVisionJob(accessToken, jobId);
    const resolved = resolveVisionSaveAction({
      status: job.status,
      suggestions: job.suggestions,
      ...selected,
    });
    await ports.logVisionAction(accessToken, {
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

export async function saveConfirmJersey(
  ports: SaveJerseyPorts,
  input: SaveJerseyInput,
): Promise<ConfirmSaveOutcome> {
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
          contentBase64: await ports.readDisplayPhoto(photo.uri, photo.role),
        })),
    );

    const response = await ports.saveUserJersey(input.accessToken, {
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

    ports.scheduleOriginalPhotoUploads(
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
        ports,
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

    ports.markJerseySaved();
    // Size is a sticky default (lock: Confirm and Save, Revision 2026-10-09). Condition is not.
    if (input.draft.size) {
      ports.stickySize.remember(input.draft.size);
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
        stickySize: ports.stickySize.get(),
        mutate: input.mutate,
      });

      if (advance.status === "session-done") {
        ports.clearPersistedCaptureSession(input.sessionId);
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

    ports.clearPersistedCaptureSession(input.sessionId);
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
