/**
 * ENG-34: the three save rules of the core loop, through the save seam the single add and the
 * stage's "Hæng N trøjer op" share (`saveConfirmJersey`, `hangUpJerseys`).
 *
 * 1. Save needs a side, a club-scoped season and one photo, plus the fields CONTEXT.md's Save
 *    names (type, size, condition); never a kit, manufacturer, brand, player or badge.
 * 2. Vision never blocks Save: not a failed read, not a slow or failing Vision log after it.
 * 3. Nothing is saved without the Collector's tap, offline included: an offline save keeps the
 *    draft and nothing retries on its own.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  saveUserJersey: vi.fn(),
  fetchVisionJob: vi.fn(),
  logVisionAction: vi.fn(),
  clearPersistedCaptureSession: vi.fn(),
}));

vi.mock("@/api/collection", () => ({ saveUserJersey: api.saveUserJersey }));
vi.mock("@/api/vision", () => ({
  fetchVisionJob: api.fetchVisionJob,
  logVisionAction: api.logVisionAction,
}));
vi.mock("@/capture/photoBytes", () => ({ readPreparedPhotoBase64: async () => "AAAA" }));
vi.mock("@/capture/uploadPhotoOriginal", () => ({ scheduleOriginalPhotoUploads: () => undefined }));
vi.mock("@/capture/captureFlow", () => ({
  clearPersistedCaptureSession: api.clearPersistedCaptureSession,
}));
vi.mock("@/prefs/stickySizeStore", () => ({
  stickySize: { remember: () => undefined, get: () => null },
}));
vi.mock("@/session/addSession", () => ({ markJerseySaved: () => undefined }));

import {
  canSave,
  createCaptureSession,
  getActiveDraft,
  selectDraftCondition,
  selectDraftKitType,
  selectDraftSize,
  setDraftCatalogSide,
  setDraftSeason,
} from "../../src/capture/captureSession";
import type {
  CaptureJerseyDraft,
  CaptureSessionState,
} from "../../src/capture/captureSessionTypes";
import { hangUpJerseys } from "../../src/capture/hangUpJerseys";
import { saveConfirmJersey } from "../../src/capture/saveConfirmJersey";

const SAVED_JERSEY = { id: "jersey-1", photos: [{ id: "photo-1" }], seasonLabel: "2023/24" };

/** One photo, a club, a season of that club, and the fields CONTEXT.md's Save names. Nothing else. */
function minimalDraft(side: "club" | "nationalTeam" = "club"): CaptureJerseyDraft {
  let state: CaptureSessionState = createCaptureSession(["file:///photos/front.jpg"]);
  const id = getActiveDraft(state).id;
  state = setDraftCatalogSide(
    state,
    id,
    side === "club"
      ? { id: "club-1", label: "FC København", kind: "club" }
      : { id: "nt-1", label: "Danmark", kind: "national_team" },
  );
  state = setDraftSeason(state, id, "season-1", "2023/24");
  state = selectDraftKitType(state, id, "home");
  state = selectDraftSize(state, id, "m");
  state = selectDraftCondition(state, id, 7);
  return getActiveDraft(state);
}

function save(draft: CaptureJerseyDraft, visionJobId: string | null = null) {
  return saveConfirmJersey({
    draft,
    sessionId: "session-1",
    accessToken: "token",
    visionJobId,
    selectedSeasonLabel: draft.seasonLabel,
    branch: "single",
    mutate: () => null,
  });
}

const NEVER = new Promise<never>(() => undefined);

/** The outcome, or "still waiting" when it has not settled after the microtasks and a tick. */
async function settledOrWaiting<T>(promise: Promise<T>): Promise<T | "still waiting"> {
  return Promise.race([
    promise,
    new Promise<"still waiting">((resolve) => setTimeout(() => resolve("still waiting"), 20)),
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  api.saveUserJersey.mockResolvedValue({ jersey: SAVED_JERSEY, visionJobId: null });
  api.fetchVisionJob.mockResolvedValue({ status: "succeeded", suggestions: [] });
  api.logVisionAction.mockResolvedValue(undefined);
});

describe("rule 1: save needs a side, a club-scoped season and one photo", () => {
  it("saves a club jersey with one photo and sends no kit, player or badge", async () => {
    const draft = minimalDraft();
    expect(draft.photos).toHaveLength(1);
    expect(canSave(draft)).toBe(true);

    const outcome = await save(draft);

    expect(outcome.status).toBe("saved");
    expect(api.saveUserJersey).toHaveBeenCalledTimes(1);
    const payload = api.saveUserJersey.mock.calls[0]?.[1];
    expect(payload).toMatchObject({ clubId: "club-1", seasonId: "season-1", catalogKitId: null });
    expect(payload.nationalTeamId).toBeUndefined();
    expect(payload.playerId).toBeUndefined();
    expect(payload.patchIds).toBeUndefined();
    expect(payload.photos).toHaveLength(1);
  });

  it("saves a national team jersey without a club", async () => {
    const outcome = await save(minimalDraft("nationalTeam"));

    expect(outcome.status).toBe("saved");
    const payload = api.saveUserJersey.mock.calls[0]?.[1];
    expect(payload).toMatchObject({ nationalTeamId: "nt-1", seasonId: "season-1" });
    expect(payload.clubId).toBeUndefined();
  });

  it.each([
    ["no photo", (draft: CaptureJerseyDraft) => ({ ...draft, photos: [] })],
    ["no side", (draft: CaptureJerseyDraft) => ({ ...draft, clubId: null, clubLabel: null })],
    ["no season", (draft: CaptureJerseyDraft) => ({ ...draft, seasonId: null })],
  ])("never sends a jersey with %s", async (_case, strip) => {
    const draft = strip(minimalDraft());
    expect(canSave(draft)).toBe(false);

    const outcome = await save(draft);

    expect(outcome.status).toBe("blocked");
    expect(api.saveUserJersey).not.toHaveBeenCalled();
  });
});

describe("rule 2: Vision never blocks save", () => {
  it("saves a jersey picked by hand after Vision found nothing", async () => {
    const draft: CaptureJerseyDraft = {
      ...minimalDraft(),
      identityRead: {
        key: "read-1",
        jobId: null,
        suggestion: null,
        applied: false,
        catalogMiss: true,
        catalogMissHint: null,
      },
    };
    expect(canSave(draft)).toBe(true);

    expect((await save(draft)).status).toBe("saved");
  });

  it("reports the jersey saved while the Vision log after it has not answered", async () => {
    api.fetchVisionJob.mockReturnValue(NEVER);

    const outcome = await settledOrWaiting(save(minimalDraft(), "job-1"));

    expect(outcome).toMatchObject({ status: "saved" });
  });

  it("still logs the Vision action for the saved jersey", async () => {
    await save(minimalDraft(), "job-1");

    await vi.waitFor(() =>
      expect(api.logVisionAction).toHaveBeenCalledWith(
        "token",
        expect.objectContaining({ jobId: "job-1", userJerseyId: "jersey-1" }),
      ),
    );
  });

  it("reports the jersey saved when the Vision log after it fails", async () => {
    api.fetchVisionJob.mockRejectedValue(new Error("Vision is down"));

    expect((await save(minimalDraft(), "job-1")).status).toBe("saved");
  });
});

describe("rule 3: nothing is saved without the Collector's tap, offline included", () => {
  it("keeps the draft and says offline when the request never reached the API", async () => {
    api.saveUserJersey.mockRejectedValue(new TypeError("Network request failed"));

    const outcome = await save(minimalDraft());

    expect(outcome).toEqual({ status: "error", offline: true });
    expect(api.clearPersistedCaptureSession).not.toHaveBeenCalled();
  });

  it("stops the hang-up at the first offline jersey and leaves the rest for the next tap", async () => {
    const calls: string[] = [];
    const result = await hangUpJerseys({
      draftIds: ["a", "b", "c"],
      save: async (draftId) => {
        calls.push(draftId);
        return draftId === "a"
          ? { jerseyId: "jersey-a", offline: false }
          : { jerseyId: null, offline: true };
      },
    });

    expect(calls).toEqual(["a", "b"]);
    expect(result).toEqual({
      saved: [{ draftId: "a", jerseyId: "jersey-a" }],
      failedIds: ["b", "c"],
      offline: true,
    });
  });

  it("saves only the jerseys the tap named", async () => {
    const calls: string[] = [];
    await hangUpJerseys({
      draftIds: ["b"],
      save: async (draftId) => {
        calls.push(draftId);
        return { jerseyId: `jersey-${draftId}`, offline: false };
      },
    });

    expect(calls).toEqual(["b"]);
  });
});
