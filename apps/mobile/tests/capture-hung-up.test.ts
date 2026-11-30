import { describe, expect, it } from "vitest";
import {
  completeOverviewDraft,
  overviewLeaveAction,
  unsavedDraftCount,
} from "../src/capture/captureOverview";
import {
  applyGroupingSuggestion,
  createCaptureSession,
  markOverviewSession,
  restoreHungDrafts,
  selectDraftCondition,
  selectDraftKitType,
  selectDraftSize,
  setDraftCatalogSide,
  setDraftSeason,
} from "../src/capture/captureSession";
import type { CaptureJerseyDraft, CaptureSessionState } from "../src/capture/captureSessionTypes";
import {
  addRun,
  batchScreen,
  continueWithHung,
  failedUploadView,
  type HangBatch,
  hungUpView,
} from "../src/capture/hangBatch";
import { hangUpJerseys } from "../src/capture/hangUpJerseys";
import { buildTheme } from "../src/kit-theme/theme";
import { hungUpSceneStyle } from "../src/ui/hung-up-scene-style";

const URIS = Array.from({ length: 6 }, (_, index) => `file:///photos/h-${index}.jpg`);

/** Three complete jerseys of two photos each. */
function session(): CaptureSessionState {
  const base = createCaptureSession(URIS);
  const idOf = (index: number) => base.photoIdByUri?.[URIS[index] ?? ""] ?? "";
  let state = applyGroupingSuggestion(
    base,
    {
      groups: [
        { photoIds: [idOf(0), idOf(1)], confidence: 90 },
        { photoIds: [idOf(2), idOf(3)], confidence: 90 },
        { photoIds: [idOf(4), idOf(5)], confidence: 90 },
      ],
    },
    {},
  );
  for (const draft of state.drafts) {
    state = setDraftCatalogSide(state, draft.id, { id: "club-1", label: "FCK", kind: "club" });
    state = setDraftSeason(state, draft.id, "season-1", "2023/24");
    state = selectDraftKitType(state, draft.id, "home");
    state = selectDraftSize(state, draft.id, "m");
    state = selectDraftCondition(state, draft.id, 7);
  }
  return markOverviewSession(state);
}

function three(): [CaptureJerseyDraft, CaptureJerseyDraft, CaptureJerseyDraft] {
  const [a, b, c] = session().drafts;
  if (!a || !b || !c) {
    throw new Error("expected three jerseys");
  }
  return [a, b, c];
}

/** A hang-up where the jerseys named in `failing` do not reach the API. */
async function run(drafts: CaptureJerseyDraft[], failing: string[] = [], offline = false) {
  return hangUpJerseys({
    draftIds: drafts.map((draft) => draft.id),
    save: async (draftId) =>
      failing.includes(draftId)
        ? { jerseyId: null, offline }
        : { jerseyId: `jersey-${draftId}`, offline: false },
  });
}

describe("what one hang-up leaves behind", () => {
  it("keeps the jerseys that went up and names the ones that did not", async () => {
    const [a, b, c] = three();
    const result = await run([a, b, c], [b.id]);
    expect(result.saved.map((entry) => entry.draftId)).toEqual([a.id, c.id]);
    expect(result.failedIds).toEqual([b.id]);
    expect(result.offline).toBe(false);
  });

  it("stops at once without a network and counts the rest as not saved", async () => {
    const [a, b, c] = three();
    const tried: string[] = [];
    const result = await hangUpJerseys({
      draftIds: [a.id, b.id, c.id],
      save: async (draftId) => {
        tried.push(draftId);
        return { jerseyId: null, offline: true };
      },
    });
    expect(tried).toEqual([a.id]);
    expect(result).toEqual({ saved: [], failedIds: [a.id, b.id, c.id], offline: true });
  });
});

describe("the batch across retries", () => {
  it("retries one failed jersey alone and leaves the other where it is", async () => {
    const [a, b, c] = three();
    const first = addRun(null, [a, b, c], await run([a, b, c], [b.id, c.id]));
    expect(batchScreen(first)).toBe("failed");

    const second = addRun(first, [b], await run([b]));
    expect(second.hung.map((entry) => entry.draft.id)).toEqual([a.id, b.id]);
    expect(second.failed.map((draft) => draft.id)).toEqual([c.id]);
    expect(batchScreen(second)).toBe("failed");

    const third = addRun(second, [c], await run([c]));
    expect(third.hung).toHaveLength(3);
    expect(batchScreen(third)).toBe("hung");
  });

  it("keeps a jersey that fails again, without doubling it", async () => {
    const [a, b] = three();
    const first = addRun(null, [a, b], await run([a, b], [b.id]));
    const again = addRun(first, [b], await run([b], [b.id], true));
    expect(again.failed.map((draft) => draft.id)).toEqual([b.id]);
    expect(again.hung).toHaveLength(1);
    expect(again.offline).toBe(true);
  });

  it("goes on with what is saved, or back to the overview when nothing is", async () => {
    const [a, b] = three();
    const partly = addRun(null, [a, b], await run([a, b], [b.id]));
    const onward = continueWithHung(partly);
    expect(onward && batchScreen(onward)).toBe("hung");

    const none = addRun(null, [a, b], await run([a, b], [a.id, b.id]));
    expect(continueWithHung(none)).toBeNull();
  });

  it("keeps the reason for the others when one retried jersey gets up", async () => {
    const [a, b, c] = three();
    const offline = addRun(null, [a, b, c], await run([a, b, c], [a.id], true));

    const afterOne = addRun(offline, [a], await run([a]));

    expect(afterOne.failed.map((draft) => draft.id)).toEqual([b.id, c.id]);
    expect(failedUploadView(afterOne).caption).toBe("Forbindelsen røg. De andre 2 er gemt.");
  });

  it("shows the overview when there is no batch", () => {
    expect(batchScreen(null)).toBe("overview");
  });
});

describe("board 15, upload failed", () => {
  it("counts the photos that did not get up and the ones that are saved", async () => {
    const [a, b, c] = three();
    const batch = addRun(null, [a, b, c], await run([a, b, c], [c.id], true));
    const view = failedUploadView(batch);

    expect(view.title).toBe("2 fotos kom ikke med");
    expect(view.caption).toBe("Forbindelsen røg. De andre 4 er gemt.");
    expect(view.retryLabel).toBe("Prøv de 2 igen");
    expect(view.continueLabel).toBe("Fortsæt med 4");
    expect(view.photos.map((photo) => photo.draftId)).toEqual([c.id, c.id]);
    expect(view.photos[0]?.label).toBe("Prøv trøje 1 igen, foto 1 af 2");
  });

  it("does not blame the connection when the API said no, and offers the way back", async () => {
    const [a] = three();
    const single = { ...a, photos: a.photos.slice(0, 1) };
    const view = failedUploadView(addRun(null, [single], await run([single], [a.id])));

    expect(view.title).toBe("1 foto kom ikke med");
    expect(view.caption).toBe("Det kunne ikke gemmes.");
    expect(view.retryLabel).toBe("Prøv igen");
    expect(view.continueLabel).toBe("Tilbage til trøjerne");
  });
});

describe("board Bulk 6, hung up", () => {
  async function hung(): Promise<HangBatch> {
    const drafts = three();
    return addRun(null, drafts, await run(drafts));
  }

  it("says how many went up, how many there are now, and shows each", async () => {
    const view = hungUpView(await hung(), { total: 33, unfinished: false });

    expect(view.titleLines).toEqual(["Tre nye på", "stativet"]);
    expect(view.caption).toBe("Nu har du 33 trøjer.");
    expect(view.jerseys).toHaveLength(3);
    expect(view.jerseys[0]?.uri).toBe(URIS[0]);
    expect(view.secondary).toEqual({ kind: "more", label: "Tag flere" });
  });

  it("leaves the total out until it is known, and offers the unfinished ones", async () => {
    const view = hungUpView(await hung(), { total: null, unfinished: true });

    expect(view.caption).toBeNull();
    expect(view.secondary).toEqual({ kind: "rest", label: "Fortsæt med resten" });
  });

  it("hangs at most eight and writes large counts as figures", async () => {
    const [a] = three();
    const many = Array.from({ length: 13 }, (_, index) => ({ ...a, id: `many-${index}` }));
    const view = hungUpView(addRun(null, many, await run(many)), {
      total: 40,
      unfinished: false,
    });

    expect(view.titleLines).toEqual(["13 nye på", "stativet"]);
    expect(view.jerseys).toHaveLength(8);
  });

  it("speaks of one jersey in the singular", async () => {
    const [a] = three();
    const view = hungUpView(addRun(null, [a], await run([a])), { total: 1, unfinished: false });

    expect(view.titleLines).toEqual(["En ny på", "stativet"]);
    expect(view.caption).toBe("Nu har du 1 trøje.");
  });
});

describe("undo of the whole batch", () => {
  it("puts the jerseys back as they were, ready to hang up again", () => {
    const before = session();
    let after = before;
    for (const draft of before.drafts.slice(0, 2)) {
      after = completeOverviewDraft(after, draft.id);
    }
    expect(unsavedDraftCount(after)).toBe(1);

    const restored = restoreHungDrafts(after, before.drafts.slice(0, 2));

    expect(restored.drafts).toEqual(before.drafts);
    expect(restored.savedDrafts).toEqual([]);
    expect(restored.activeDraftId).toBe(before.drafts[0]?.id);
    expect(overviewLeaveAction(restored)).toBe("park");
  });

  it("keeps a jersey saved before the batch as saved", () => {
    const before = session();
    const [first, second] = before.drafts;
    if (!first || !second) {
      throw new Error("expected two jerseys");
    }
    let after = completeOverviewDraft(before, first.id);
    after = completeOverviewDraft(after, second.id);

    const restored = restoreHungDrafts(after, [second]);

    expect(restored.savedDrafts?.map((entry) => entry.draftId)).toEqual([first.id]);
    expect(restored.drafts.map((draft) => draft.id)).toContain(second.id);
  });
});

describe("the hung-up motion", () => {
  const moving = buildTheme({ scheme: "light", reduceMotion: false });
  const still = buildTheme({ scheme: "light", reduceMotion: true });

  it("drops and swings eight jerseys, 45 ms apart, in under 700 ms", () => {
    const style = hungUpSceneStyle(moving, 8);
    const ends = Array.from({ length: 8 }, (_, index) => {
      const landing = style.landing(index);
      return landing.animationDelay + landing.animationDuration;
    });

    expect(Math.max(...ends)).toBeLessThan(700);
    expect(style.doneAfter).toBe(Math.max(...ends));
    expect(style.landing(1).animationDelay - style.landing(0).animationDelay).toBe(45);
    const frames = style.landing(0).animationName;
    expect(frames["0%"].transform[0]).toEqual({ translateY: -24 });
    expect(frames["45%"].transform[1]).toEqual({ rotate: "3deg" });
  });

  it("is only a fade with reduce motion", () => {
    const style = hungUpSceneStyle(still, 8);

    for (const frame of Object.values(style.landing(0).animationName)) {
      expect(frame.transform).toEqual([{ translateY: 0 }, { rotate: "0deg" }]);
    }
    expect(style.landing(0).animationName["0%"].opacity).toBe(0);
    expect(style.landing(0).animationName["100%"].opacity).toBe(1);
    expect(style.landing(7).animationDelay).toBe(0);
  });
});
