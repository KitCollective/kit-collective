import { saveUserJersey } from "@/api/collection";
import { fetchVisionJob, logVisionAction } from "@/api/vision";
import { clearPersistedCaptureSession } from "@/capture/captureFlow";
import { readPreparedPhotoBase64 } from "@/capture/photoBytes";
import type { SaveJerseyPorts } from "@/capture/saveConfirmJersey";
import { scheduleOriginalPhotoUploads } from "@/capture/uploadPhotoOriginal";
import { stickySize } from "@/prefs/stickySizeStore";
import { markJerseySaved } from "@/session/addSession";

/** The app's own API, photo files and stores, for `saveConfirmJersey`. */
export const appSavePorts: SaveJerseyPorts = {
  saveUserJersey,
  fetchVisionJob,
  logVisionAction,
  readDisplayPhoto: (uri, role) => readPreparedPhotoBase64(uri, role, "display"),
  scheduleOriginalPhotoUploads,
  clearPersistedCaptureSession,
  markJerseySaved,
  stickySize,
};
