import { saveUserJersey } from "@/api/collection";
import { fetchVisionJob, logVisionAction } from "@/api/vision";
import { clearPersistedCaptureSession } from "@/capture/captureFlow";
import { readPreparedPhotoBase64 } from "@/capture/photoBytes";
import { type ConfirmSaveOutcome, type SaveJerseyInput, saveJersey } from "@/capture/saveJersey";
import { scheduleOriginalPhotoUploads } from "@/capture/uploadPhotoOriginal";
import { stickySize } from "@/prefs/stickySizeStore";
import { markJerseySaved } from "@/session/addSession";

export type { ConfirmSaveOutcome };

/** Save with the app's own API, photo files and stores (the logic is `saveJersey`). */
export function saveConfirmJersey(input: SaveJerseyInput): Promise<ConfirmSaveOutcome> {
  return saveJersey(
    {
      saveUserJersey,
      fetchVisionJob,
      logVisionAction,
      readDisplayPhoto: (uri, role) => readPreparedPhotoBase64(uri, role, "display"),
      scheduleOriginalPhotoUploads,
      clearPersistedCaptureSession,
      markJerseySaved,
      stickySize,
    },
    input,
  );
}
