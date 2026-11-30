import type { VisionSuggestRequest } from "@kit/api-contract";
import { describe, expect, it, vi } from "vitest";
import { resolveCameraAccess } from "../src/capture/cameraAccess";
import { createCaptureSession, getActiveDraft } from "../src/capture/captureSession";
import { type IdentityBlockInput, resolveIdentityBlock } from "../src/capture/confirmIdentityBlock";
import { IDENTITY_TIMEOUT_ERROR } from "../src/capture/identityDraftQueue";
import { isNetworkFailure, offlinePhotosCopy } from "../src/capture/offline";
import { saveFailureMessage } from "../src/capture/saveFailureMessage";
import { groupSeasonsByDecade, initialDecade } from "../src/capture/seasonDecades";
import { type IdentityReadDeps, runIdentityRead } from "../src/capture/use-confirm-vision";

const block = (overrides: Partial<IdentityBlockInput> = {}) =>
  resolveIdentityBlock({
    draft: getActiveDraft(createCaptureSession(["file:///photos/front.jpg"])),
    visionOn: true,
    inFlight: false,
    filledByVision: false,
    suggestion: null,
    ...overrides,
  });

describe("Confirm states that no board draws", () => {
  it("asks about a low-confidence guess instead of filling it in", () => {
    const model = block({
      suggestion: { clubLabel: "Arsenal", seasonLabel: "2011/12", type: "home" },
    });

    expect(model.label).toBe("Vision er ikke sikker");
    expect(model.headline).toBe("Arsenal?");
    expect(model.season).toBe("2011/12");
    expect(model.detail).toBe("Hjemme");
    expect(model.actions.map((action) => action.label)).toEqual(["Brug forslaget", "Vælg selv"]);
  });

  it("says Vision is off and lets the collector choose", () => {
    const model = block({ visionOn: false });

    expect(model.label).toBe("Vision er slået fra");
    expect(model.pill?.action).toBe("open-data");
  });

  it("does not claim Vision looked when it was never reached", () => {
    const model = block({ unreached: true });

    expect(model.label).toBe("Du er offline");
    expect(model.pill?.action).toBe("open-data");
  });

  it("says the quota is used up, not that Vision is switched off", () => {
    const model = block({ visionOn: false, visionUsedUp: true });

    expect(model.label).toBe("Vision er brugt op denne måned");
    expect(model.pill?.action).toBe("open-data");
  });
});

describe("camera access", () => {
  it("sends a denied collector to the phone's settings, with the gallery as the way round", () => {
    const access = resolveCameraAccess({ granted: false, status: "denied" });

    expect(access).toMatchObject({
      kind: "denied",
      primary: { label: "Åbn Indstillinger", action: "open-settings" },
      secondary: { label: "Vælg fra galleri", action: "gallery" },
    });
  });

  it("shows the camera before the collector has been asked", () => {
    expect(resolveCameraAccess(null).kind).toBe("camera");
    expect(resolveCameraAccess({ granted: false, status: "undetermined" }).kind).toBe("camera");
    expect(resolveCameraAccess({ granted: true, status: "granted" }).kind).toBe("camera");
  });
});

describe("offline", () => {
  it("says how many photos were kept", () => {
    expect(offlinePhotosCopy(3).title).toBe("3 fotos er gemt");
    expect(offlinePhotosCopy(1).title).toBe("1 foto er gemt");
    expect(offlinePhotosCopy(3).body).toContain("Du er offline");
  });

  it("tells a lost connection from an answer the app did not like", () => {
    expect(isNetworkFailure(new TypeError("Network request failed"))).toBe(true);
    expect(isNetworkFailure(new Error("fetch failed: Could not connect to the server."))).toBe(
      true,
    );
    expect(
      isNetworkFailure(Object.assign(new Error("Kunne ikke starte Vision"), { status: 500 })),
    ).toBe(false);
    expect(isNetworkFailure(new Error(IDENTITY_TIMEOUT_ERROR))).toBe(false);
    expect(isNetworkFailure(new TypeError("undefined is not a function"))).toBe(false);
  });

  it("says the photos are safe when Save found no network", () => {
    expect(saveFailureMessage(false)).toBe("Kunne ikke gemme trøjen");
    expect(saveFailureMessage(true)).toBe("Du er offline. Fotos er gemt på telefonen");
  });

  const readWith = async (startJob: IdentityReadDeps["startJob"]) => {
    const onOffline = vi.fn();
    const settleIdle = vi.fn();
    await runIdentityRead({
      draftId: "draft-1",
      buildRequest: async (): Promise<VisionSuggestRequest> => ({
        draftId: "draft-1",
        photos: [{ role: "front", contentBase64: "AAAA" }],
      }),
      startJob,
      fetchJob: async () => {
        throw new Error("not reached");
      },
      onJobStarted: () => {},
      applyReady: async () => {},
      settleIdle,
      onOffline,
      log: { info: () => {}, error: () => {} },
    });
    return { onOffline, settleIdle };
  };

  it("reports a Vision read that found no network as offline", async () => {
    const { onOffline, settleIdle } = await readWith(async () => {
      throw new TypeError("Network request failed");
    });

    expect(onOffline).toHaveBeenCalledTimes(1);
    expect(settleIdle).toHaveBeenCalledTimes(1);
  });

  it("does not call a Vision server error offline", async () => {
    const { onOffline, settleIdle } = await readWith(async () => {
      throw Object.assign(new Error("Kunne ikke starte Vision"), { status: 503 });
    });

    expect(onOffline).not.toHaveBeenCalled();
    expect(settleIdle).toHaveBeenCalledTimes(1);
  });
});

describe("season picker", () => {
  const seasons = ["1998/99", "2011/12", "2019/20", "2020/21", "2010/11"].map((label) => ({
    id: label,
    label,
  }));

  it("groups seasons by decade, newest first", () => {
    const decades = groupSeasonsByDecade(seasons);

    expect(decades.map((decade) => decade.label)).toEqual(["2020'erne", "2010'erne", "1990'erne"]);
    expect(decades[1]?.seasons.map((season) => season.label)).toEqual([
      "2019/20",
      "2011/12",
      "2010/11",
    ]);
  });

  it("opens on the decade of the chosen season, else the newest", () => {
    const decades = groupSeasonsByDecade(seasons);

    expect(initialDecade(decades, "1998/99")).toBe("1990");
    expect(initialDecade(decades, null)).toBe("2020");
    expect(initialDecade([], null)).toBeNull();
  });
});
