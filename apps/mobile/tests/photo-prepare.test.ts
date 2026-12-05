import { VISION_GROUPING_UPLOAD_MAX_EDGE } from "@kit/api-contract";
import { centerCrop4x5Rect, STRIP_VARIANT_WIDTH, UNIVERSAL_PHOTO_ROLES } from "@kit/domain";
import { beforeEach, describe, expect, it } from "vitest";
import type { CaptureJerseyDraft } from "../src/capture/captureSessionTypes";
import {
  clearDevicePhotoPrepareCacheForTests,
  DISPLAY_MAX_EDGE_OTHER,
  DISPLAY_MAX_EDGE_UNIVERSAL,
  maxEdgeForPrepare,
  type PhotoManipulatorAction,
  type PhotoManipulatorAdapter,
  prepareDevicePhoto,
  readPreparedDevicePhotoBase64,
  readPreparedDevicePhotoUri,
  resizeActionForMaxLongEdge,
  scheduleDevicePhotoPrepare,
  trackedAdapter,
  VISION_IDENTITY_MAX_EDGE,
  waitingPrepareCalls,
  warmDevicePrepareForDraft,
} from "../src/capture/photoPrepare";

function createFakeAdapter(
  info: { width: number; height: number },
  base64 = "ZmFrZS1qcGVn",
): PhotoManipulatorAdapter & {
  calls: Array<{
    uri: string;
    actions: unknown[];
    options: { compress: number; format: string; includeBase64: boolean };
  }>;
} {
  const calls: Array<{
    uri: string;
    actions: unknown[];
    options: { compress: number; format: string; includeBase64: boolean };
  }> = [];

  const adapter = {
    async getImageInfo() {
      return info;
    },
    async manipulateAsync(
      uri: string,
      actions: PhotoManipulatorAction[],
      options: { compress: number; format: "jpeg"; includeBase64: boolean },
    ) {
      calls.push({ uri, actions, options });
      let width = info.width;
      let height = info.height;
      for (const action of actions) {
        if ("crop" in action) {
          width = action.crop.width;
          height = action.crop.height;
        } else if ("resize" in action) {
          width = action.resize.width ?? width;
          height = action.resize.height ?? height;
        }
      }
      return {
        uri: `${uri}.prepared.jpg`,
        width,
        height,
        base64: options.includeBase64 ? base64 : undefined,
      };
    },
    calls,
  };

  return adapter;
}

describe("maxEdgeForPrepare", () => {
  it("targets ~1600 px long edge for universal display roles", () => {
    for (const role of UNIVERSAL_PHOTO_ROLES) {
      expect(maxEdgeForPrepare("display", role)).toBe(DISPLAY_MAX_EDGE_UNIVERSAL);
    }
  });

  it("targets ~2400 px long edge for Andet display", () => {
    expect(maxEdgeForPrepare("display", "other")).toBe(DISPLAY_MAX_EDGE_OTHER);
  });

  it("targets Vision identity at ≤1536 px", () => {
    expect(maxEdgeForPrepare("visionIdentity", "front")).toBe(VISION_IDENTITY_MAX_EDGE);
    expect(maxEdgeForPrepare("visionIdentity", "other")).toBe(VISION_IDENTITY_MAX_EDGE);
  });

  it("uploads photos for grouping at the size reading needs, ≤1536 px", () => {
    expect(maxEdgeForPrepare("groupingUpload", "other")).toBe(VISION_GROUPING_UPLOAD_MAX_EDGE);
    expect(VISION_GROUPING_UPLOAD_MAX_EDGE).toBe(VISION_IDENTITY_MAX_EDGE);
  });

  it("targets strip width for Confirm hub tiles", () => {
    expect(maxEdgeForPrepare("strip", "front")).toBe(STRIP_VARIANT_WIDTH);
  });
});

describe("resizeActionForMaxLongEdge", () => {
  it("returns null when the long edge is already within the cap", () => {
    expect(resizeActionForMaxLongEdge(1200, 800, 1600)).toBeNull();
    expect(resizeActionForMaxLongEdge(800, 1200, 1600)).toBeNull();
  });

  it("scales landscape photos by width", () => {
    expect(resizeActionForMaxLongEdge(4000, 3000, 1600)).toEqual({
      resize: { width: 1600 },
    });
  });

  it("scales portrait photos by height", () => {
    expect(resizeActionForMaxLongEdge(3000, 4000, 1600)).toEqual({
      resize: { height: 1600 },
    });
  });
});

describe("prepareDevicePhoto", () => {
  beforeEach(() => {
    clearDevicePhotoPrepareCacheForTests();
  });

  it("always requests JPEG output (HEIC/PNG become JPEG)", async () => {
    const adapter = createFakeAdapter({ width: 1200, height: 900 });
    const prepared = await prepareDevicePhoto(
      "file:///photos/front.heic",
      "front",
      "display",
      adapter,
    );

    expect(prepared.format).toBe("jpeg");
    expect(adapter.calls[0]).toMatchObject({
      options: { format: "jpeg" },
    });
    expect(prepared.base64).toBe("ZmFrZS1qcGVn");
  });

  it("does not emit PNG for gallery/camera/files paths", async () => {
    const adapter = createFakeAdapter({ width: 800, height: 600 });
    await prepareDevicePhoto("file:///photos/input.png", "back", "display", adapter);

    const call = adapter.calls[0];
    expect(call?.options.format).toBe("jpeg");
    expect(call?.options.format).not.toBe("png");
  });

  it("resizes when the long edge exceeds the role cap", async () => {
    const adapter = createFakeAdapter({ width: 3200, height: 2400 });
    const prepared = await prepareDevicePhoto(
      "file:///photos/detail.heic",
      "other",
      "display",
      adapter,
    );

    expect(adapter.calls[0]?.actions).toEqual([{ resize: { width: DISPLAY_MAX_EDGE_OTHER } }]);
    expect(prepared.width).toBe(DISPLAY_MAX_EDGE_OTHER);
  });

  it("re-encodes without resize when already under the cap (HEIC → JPEG)", async () => {
    const adapter = createFakeAdapter({ width: 1024, height: 768 });
    await prepareDevicePhoto("file:///photos/front.heic", "front", "display", adapter);

    expect(adapter.calls[0]?.actions).toEqual([]);
  });

  it("uses the Vision identity cap before bytes leave the device", async () => {
    const adapter = createFakeAdapter({ width: 3000, height: 2000 });
    await prepareDevicePhoto("file:///photos/front.jpg", "front", "visionIdentity", adapter);

    expect(adapter.calls[0]?.actions).toEqual([{ resize: { width: VISION_IDENTITY_MAX_EDGE } }]);
  });

  it("center-crops and resizes for strip prepare", async () => {
    const adapter = createFakeAdapter({ width: 1600, height: 1200 });
    const prepared = await prepareDevicePhoto(
      "file:///photos/front.jpg",
      "front",
      "strip",
      adapter,
      { includeBase64: false },
    );

    const crop = centerCrop4x5Rect(1600, 1200);
    expect(adapter.calls[0]?.actions).toEqual([
      { crop },
      { resize: { width: STRIP_VARIANT_WIDTH, height: 800 } },
    ]);
    expect(prepared.base64).toBeUndefined();
    expect(prepared.width).toBe(STRIP_VARIANT_WIDTH);
  });

  it("resizes without crop for lightbox prepare", async () => {
    const adapter = createFakeAdapter({ width: 3200, height: 2400 });
    await prepareDevicePhoto("file:///photos/front.jpg", "front", "lightbox", adapter, {
      includeBase64: false,
    });

    expect(adapter.calls[0]?.actions).toEqual([{ resize: { width: DISPLAY_MAX_EDGE_UNIVERSAL } }]);
    expect(adapter.calls[0]?.options.includeBase64).toBe(false);
  });
});

describe("scheduleDevicePhotoPrepare", () => {
  beforeEach(() => {
    clearDevicePhotoPrepareCacheForTests();
  });

  it("warms the cache without blocking later Save/Vision reads", async () => {
    const adapter = createFakeAdapter({ width: 4000, height: 3000 });
    scheduleDevicePhotoPrepare("file:///photos/camera-shot.heic", "front", "display", adapter);
    const base64 = await readPreparedDevicePhotoBase64(
      "file:///photos/camera-shot.heic",
      "front",
      "display",
      adapter,
    );

    expect(base64).toBe("ZmFrZS1qcGVn");
    expect(adapter.calls).toHaveLength(1);
  });

  it("retries prepare after a transient warm failure", async () => {
    let shouldFail = true;
    const adapter: PhotoManipulatorAdapter & { calls: unknown[] } = {
      calls: [],
      async getImageInfo() {
        if (shouldFail) {
          throw new Error("file not ready");
        }
        return { width: 1200, height: 900 };
      },
      async manipulateAsync(uri, actions, options) {
        this.calls.push({ uri, actions, options });
        return {
          uri: `${uri}.prepared.jpg`,
          width: 1200,
          height: 900,
          base64: options.includeBase64 ? "ZmFrZS1qcGVn" : undefined,
        };
      },
    };

    scheduleDevicePhotoPrepare("file:///photos/camera-shot.heic", "front", "display", adapter);
    await expect(
      readPreparedDevicePhotoBase64("file:///photos/camera-shot.heic", "front", "display", adapter),
    ).rejects.toThrow("file not ready");

    shouldFail = false;
    const base64 = await readPreparedDevicePhotoBase64(
      "file:///photos/camera-shot.heic",
      "front",
      "display",
      adapter,
    );

    expect(base64).toBe("ZmFrZS1qcGVn");
    expect(adapter.calls).toHaveLength(1);
  });

  it("re-reads visionIdentity bytes instead of replaying a cached shirt", async () => {
    const adapter = createFakeAdapter({ width: 1200, height: 900 });
    scheduleDevicePhotoPrepare("file:///photos/picker.jpg", "front", "visionIdentity", adapter);
    await readPreparedDevicePhotoBase64(
      "file:///photos/picker.jpg",
      "front",
      "visionIdentity",
      adapter,
    );
    await readPreparedDevicePhotoBase64(
      "file:///photos/picker.jpg",
      "front",
      "visionIdentity",
      adapter,
    );

    expect(adapter.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps no copy of a photo uploaded for grouping, so a hundred are never held at once", async () => {
    const adapter = createFakeAdapter({ width: 4032, height: 3024 });
    const uri = "file:///photos/bulk.jpg";
    await readPreparedDevicePhotoBase64(uri, "other", "groupingUpload", adapter);
    await readPreparedDevicePhotoBase64(uri, "other", "groupingUpload", adapter);

    expect(adapter.calls).toHaveLength(2);
  });
});

describe("warmDevicePrepareForDraft", () => {
  beforeEach(() => {
    clearDevicePhotoPrepareCacheForTests();
  });

  it("leaves the identity prepare to the identity read, one per Confirm open", async () => {
    const uri = "file:///photos/front.jpg";
    const draft: CaptureJerseyDraft = {
      id: "draft-1",
      clubId: null,
      clubLabel: null,
      nationalTeamId: null,
      nationalTeamLabel: null,
      seasonId: null,
      kitType: null,
      size: null,
      condition: null,
      kitTypeSelected: false,
      sizeSelected: false,
      conditionSelected: false,
      notes: "",
      playerName: "",
      playerId: null,
      playerNumber: "",
      seasonLabel: null,
      badgeEnabled: false,
      badgeId: null,
      badgeLabel: null,
      photos: [{ uri, role: "front", source: "gallery" }],
    };
    const adapter = createFakeAdapter({ width: 4000, height: 3000 });

    warmDevicePrepareForDraft(draft, adapter);
    for (const purpose of ["display", "strip", "lightbox"] as const) {
      await readPreparedDevicePhotoUri(uri, "front", purpose, adapter);
    }
    await readPreparedDevicePhotoBase64(uri, "front", "visionIdentity", adapter);

    const resizedTo = (width: number) =>
      adapter.calls.filter(
        (call) =>
          call.actions.length === 1 &&
          JSON.stringify(call.actions[0]) === JSON.stringify({ resize: { width } }),
      );
    expect(resizedTo(VISION_IDENTITY_MAX_EDGE)).toHaveLength(1);
    // display and lightbox share the 1600 edge; both warms still run
    expect(resizedTo(DISPLAY_MAX_EDGE_UNIVERSAL)).toHaveLength(2);
  });
});

describe("trackedAdapter", () => {
  it("names the call that has not returned", async () => {
    const adapter = trackedAdapter({
      getImageInfo: async () => ({ width: 10, height: 10 }),
      manipulateAsync: () => new Promise<never>(() => undefined),
    });

    void prepareDevicePhoto("file://a.jpg", "front", "visionIdentity", adapter);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(waitingPrepareCalls()).toEqual(["manipulate"]);
  });
});
