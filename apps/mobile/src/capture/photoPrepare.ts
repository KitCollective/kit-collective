import { VISION_GROUPING_UPLOAD_MAX_EDGE } from "@kit/api-contract";
import type { PhotoRole } from "@kit/domain";
import { centerCrop4x5Rect, isUniversalPhotoRole, STRIP_VARIANT_WIDTH } from "@kit/domain";
import type { CaptureJerseyDraft } from "./captureSessionTypes";

export function captureQualityForRole(role: string): number {
  return role === "other" ? 0.92 : 0.8;
}

/** Long-edge caps for on-device prepare before Save / Vision / grouping. */
export const DISPLAY_MAX_EDGE_UNIVERSAL = 1600;
export const DISPLAY_MAX_EDGE_OTHER = 2400;
export const VISION_IDENTITY_MAX_EDGE = 1536;

export type PhotoPreparePurpose =
  | "display"
  | "visionIdentity"
  /** Uploaded for grouping at the size reading needs; the server makes it small to group. */
  | "groupingUpload"
  | "strip"
  | "lightbox";

export type PhotoResizeAction = {
  resize: {
    width?: number;
    height?: number;
  };
};

export type PhotoCropAction = {
  crop: {
    originX: number;
    originY: number;
    width: number;
    height: number;
  };
};

export type PhotoManipulatorAction = PhotoResizeAction | PhotoCropAction;

export type PhotoManipulatorAdapter = {
  getImageInfo: (uri: string) => Promise<{ width: number; height: number }>;
  manipulateAsync: (
    uri: string,
    actions: PhotoManipulatorAction[],
    options: { compress: number; format: "jpeg"; includeBase64: boolean },
  ) => Promise<{ uri: string; width: number; height: number; base64?: string }>;
};

const waitingCalls: string[] = [];

/** The native calls of tracked photo reads that have not returned. */
export function waitingPrepareCalls(): string[] {
  return [...waitingCalls];
}

/**
 * The adapter, remembering which native call is open, so a read that never returns can name it.
 * Release builds keep only error-level JS logs, so the name goes into the failure line rather
 * than into a line per step.
 */
export function trackedAdapter(adapter: PhotoManipulatorAdapter): PhotoManipulatorAdapter {
  const tracked = async <T>(step: string, call: () => Promise<T>): Promise<T> => {
    waitingCalls.push(step);
    try {
      return await call();
    } finally {
      waitingCalls.splice(waitingCalls.indexOf(step), 1);
    }
  };
  return {
    getImageInfo: (uri) => tracked("getImageInfo", () => adapter.getImageInfo(uri)),
    manipulateAsync: (uri, actions, options) =>
      tracked("manipulate", () => adapter.manipulateAsync(uri, actions, options)),
  };
}

export type PreparedPhoto = {
  uri: string;
  width: number;
  height: number;
  base64?: string;
  format: "jpeg";
};

export function displayMaxEdgeForRole(role: PhotoRole): number {
  return isUniversalPhotoRole(role) ? DISPLAY_MAX_EDGE_UNIVERSAL : DISPLAY_MAX_EDGE_OTHER;
}

export function maxEdgeForPrepare(purpose: PhotoPreparePurpose, role: PhotoRole): number {
  if (purpose === "visionIdentity") {
    return VISION_IDENTITY_MAX_EDGE;
  }
  if (purpose === "groupingUpload") {
    return VISION_GROUPING_UPLOAD_MAX_EDGE;
  }
  if (purpose === "strip") {
    return STRIP_VARIANT_WIDTH;
  }
  return displayMaxEdgeForRole(role);
}

export function resizeActionForMaxLongEdge(
  width: number,
  height: number,
  maxLongEdge: number,
): PhotoResizeAction | null {
  const longEdge = Math.max(width, height);
  if (longEdge <= maxLongEdge) {
    return null;
  }
  if (width >= height) {
    return { resize: { width: maxLongEdge } };
  }
  return { resize: { height: maxLongEdge } };
}

function actionsForPurpose(
  width: number,
  height: number,
  purpose: PhotoPreparePurpose,
  role: PhotoRole,
): PhotoManipulatorAction[] {
  if (purpose === "strip") {
    const crop = centerCrop4x5Rect(width, height);
    return [
      { crop },
      {
        resize: {
          width: STRIP_VARIANT_WIDTH,
          height: Math.round((STRIP_VARIANT_WIDTH * 5) / 4),
        },
      },
    ];
  }

  const maxLongEdge = maxEdgeForPrepare(purpose, role);
  const resize = resizeActionForMaxLongEdge(width, height, maxLongEdge);
  return resize ? [resize] : [];
}

/**
 * Resize to a capped long edge and always emit JPEG (HEIC/PNG inputs become JPEG).
 * The source `uri` stays on disk for Confirm; this returns a new prepared file URI + bytes.
 */
export async function prepareDevicePhoto(
  uri: string,
  role: PhotoRole,
  purpose: PhotoPreparePurpose,
  adapter: PhotoManipulatorAdapter,
  options: { includeBase64?: boolean } = {},
): Promise<PreparedPhoto> {
  const includeBase64 = options.includeBase64 ?? (purpose !== "strip" && purpose !== "lightbox");
  const { width, height } = await adapter.getImageInfo(uri);
  const actions = actionsForPurpose(width, height, purpose, role);
  const compress = captureQualityForRole(role);

  const result = await adapter.manipulateAsync(uri, actions, {
    compress,
    format: "jpeg",
    includeBase64,
  });

  if (includeBase64 && !result.base64) {
    throw new Error("Prepared photo missing base64");
  }

  return {
    uri: result.uri,
    width: result.width,
    height: result.height,
    base64: result.base64,
    format: "jpeg",
  };
}

const prepareCache = new Map<string, Promise<PreparedPhoto>>();

function cacheKey(uri: string, role: PhotoRole, purpose: PhotoPreparePurpose): string {
  return `${uri}::${role}::${purpose}`;
}

function rememberPreparedPhoto(
  key: string,
  pending: Promise<PreparedPhoto>,
): Promise<PreparedPhoto> {
  prepareCache.set(key, pending);
  void pending.catch(() => {
    prepareCache.delete(key);
  });
  return pending;
}

/**
 * Fire-and-forget device prepare after a photo lands in the draft (camera/gallery/files).
 * Does not replace the draft URI shown on Confirm.
 */
export function scheduleDevicePhotoPrepare(
  uri: string,
  role: PhotoRole,
  purpose: PhotoPreparePurpose,
  adapter: PhotoManipulatorAdapter,
): void {
  const key = cacheKey(uri, role, purpose);
  if (prepareCache.has(key)) {
    return;
  }
  rememberPreparedPhoto(key, prepareDevicePhoto(uri, role, purpose, adapter));
}

export async function readPreparedDevicePhotoBase64(
  uri: string,
  role: PhotoRole,
  purpose: PhotoPreparePurpose,
  adapter: PhotoManipulatorAdapter,
): Promise<string> {
  const prepared = await readPreparedDevicePhoto(uri, role, purpose, adapter);
  if (!prepared.base64) {
    throw new Error("Prepared photo missing base64");
  }
  return prepared.base64;
}

export async function readPreparedDevicePhotoUri(
  uri: string,
  role: PhotoRole,
  purpose: PhotoPreparePurpose,
  adapter: PhotoManipulatorAdapter,
): Promise<string> {
  const prepared = await readPreparedDevicePhoto(uri, role, purpose, adapter);
  return prepared.uri;
}

async function readPreparedDevicePhoto(
  uri: string,
  role: PhotoRole,
  purpose: PhotoPreparePurpose,
  adapter: PhotoManipulatorAdapter,
): Promise<PreparedPhoto> {
  // Identity must re-read disk. Expo ImagePicker can reuse a URI after a new pick;
  // a cached JPEG from the previous shirt would replay the wrong club.
  // A grouping upload is sent once; caching a hundred of them would hold every photo's bytes.
  if (purpose === "visionIdentity" || purpose === "groupingUpload") {
    return prepareDevicePhoto(uri, role, purpose, adapter);
  }
  const key = cacheKey(uri, role, purpose);
  let pending = prepareCache.get(key);
  if (!pending) {
    pending = rememberPreparedPhoto(key, prepareDevicePhoto(uri, role, purpose, adapter));
  }
  return pending;
}

/**
 * Warms the display, strip and lightbox copies. Not visionIdentity: its read bypasses the cache,
 * so a warm copy would be a second prepare nothing reads.
 */
export function warmDevicePrepareForDraft(
  draft: CaptureJerseyDraft,
  adapter: PhotoManipulatorAdapter,
): void {
  for (const photo of draft.photos) {
    if (photo.role === null) {
      continue;
    }
    scheduleDevicePhotoPrepare(photo.uri, photo.role, "display", adapter);
    scheduleDevicePhotoPrepare(photo.uri, photo.role, "strip", adapter);
    scheduleDevicePhotoPrepare(photo.uri, photo.role, "lightbox", adapter);
  }
}

/** Test-only reset for vitest isolation. */
export function clearDevicePhotoPrepareCacheForTests(): void {
  prepareCache.clear();
}
