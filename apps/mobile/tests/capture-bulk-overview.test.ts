import type { VisionJobResponse } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { bulkOverviewView, jerseyQuestion } from "../src/capture/bulkOverview";
import {
  addJerseyDraft,
  applyGroupingSuggestion,
  applySharedCondition,
  applySharedSize,
  createCaptureSession,
  createMemoryCaptureSessionStore,
  reloadCaptureSession,
  selectDraftKitType,
  selectDraftSize,
  setDraftCatalogSide,
  setDraftSeason,
} from "../src/capture/captureSession";
import type { CaptureSessionState, DraftIdentityRead } from "../src/capture/captureSessionTypes";
import { hangUpJerseys } from "../src/capture/hangUpJerseys";
import {
  identityRunKey,
  isIdentityReadNeeded,
  nextQueuedIdentityDraft,
} from "../src/capture/identityDraftQueue";
import { claimIdentityRead, subscribeIdentityReads } from "../src/capture/identityReadLedger";
import { answerDraftSeason, seasonChoices } from "../src/capture/seasonCheck";

const URIS = Array.from({ length: 9 }, (_, index) => `file:///photos/p-${index}.jpg`);

/** Three jerseys of three photos each. */
function grouped(confidence = [90, 90, 90]): CaptureSessionState {
  const session = createCaptureSession(URIS);
  const ids = URIS.map((uri) => session.photoIdByUri![uri]!);
  return applyGroupingSuggestion(session, {
    groups: confidence.map((value, index) => ({
      photoIds: ids.slice(index * 3, index * 3 + 3),
      confidence: value,
    })),
  });
}

function named(state: CaptureSessionState, index: number, season = true): CaptureSessionState {
  const draftId = state.drafts[index]!.id;
  let next = setDraftCatalogSide(state, draftId, { id: "c", label: "Arsenal", kind: "club" });
  if (season) {
    next = setDraftSeason(next, draftId, "s", "2011/12");
  }
  return selectDraftKitType(next, draftId, "home");
}

const NONE = new Set<string>();

describe("which jersey asks", () => {
  it("asks only about the jersey Vision could not settle", () => {
    let state = named(grouped(), 0);
    state = named(state, 1, false);
    state = named(state, 2);
    const view = bulkOverviewView(state, { readingIds: NONE });

    expect(view.tiles.map((tile) => tile.question)).toEqual([null, "season", null]);
    expect(view.tiles.map((tile) => tile.pill)).toEqual([null, "Tjek sæson", null]);
    expect(view.askingLine).toBe("1 trøje mangler sæson");
    expect(view.firstAsking).toEqual({ draftId: state.drafts[1]!.id, question: "season" });
  });

  it("asks about the pile first, then the club, the season and the type", () => {
    const state = grouped([60, 90, 90]);
    expect(jerseyQuestion(state.drafts[0]!)).toBe("piles");
    expect(jerseyQuestion(state.drafts[1]!)).toBe("side");

    const typeless = setDraftSeason(
      setDraftCatalogSide(state, state.drafts[1]!.id, { id: "c", label: "AGF", kind: "club" }),
      state.drafts[1]!.id,
      "s",
      "2006",
    );
    expect(jerseyQuestion(typeless.drafts[1]!)).toBe("type");
  });

  it("does not ask while Vision still reads the jersey", () => {
    const state = grouped();
    const view = bulkOverviewView(state, {
      readingIds: new Set(state.drafts.map((draft) => draft.id)),
    });
    expect(view.tiles.every((tile) => tile.reading && tile.pill === null)).toBe(true);
    expect(view.askingLine).toBeNull();
    expect(view.hang.enabled).toBe(false);
  });

  it("prints the club or what is missing under each photo", () => {
    let state = named(grouped(), 0);
    state = named(state, 1, false);
    const view = bulkOverviewView(state, { readingIds: NONE });
    expect(view.title).toBe("3 trøjer");
    expect(view.tiles[0]).toMatchObject({ caption: "11/12", crestName: "Arsenal" });
    expect(view.tiles[1]!.caption).toBe("Sæson ?");
    expect(view.tiles[2]!.caption).toBe("Trøje 3");
  });
});

describe("same for all", () => {
  it("gives every unsaved jersey the size and condition in one action", () => {
    let state = selectDraftSize(grouped(), grouped().drafts[0]!.id, "s");
    state = applySharedSize(state, "m");
    state = applySharedCondition(state, 8);

    for (const draft of state.drafts) {
      expect(draft).toMatchObject({
        size: "m",
        sizeSelected: true,
        condition: 8,
        conditionSelected: true,
      });
    }
    const view = bulkOverviewView(state, { readingIds: NONE });
    expect(view.size).toBe("m");
    expect(view.condition).toBe(8);
  });

  it("shows nothing chosen once one jersey differs", () => {
    let state = applySharedSize(grouped(), "m");
    state = selectDraftSize(state, state.drafts[1]!.id, "l");
    expect(bulkOverviewView(state, { readingIds: NONE }).size).toBeNull();
  });

  it("also gives them to a jersey made afterwards, and keeps them over a reload", () => {
    const store = createMemoryCaptureSessionStore();
    let state: CaptureSessionState = { ...grouped(), store };
    state = applySharedCondition(applySharedSize(state, "l"), 6);
    state = addJerseyDraft(state);
    expect(state.drafts.at(-1)).toMatchObject({ size: "l", condition: 6 });
    expect(reloadCaptureSession(store)!.sharedSize).toBe("l");
  });

  it("hangs up the jerseys that ask nothing, once each has a size and a condition", () => {
    let state = named(grouped(), 0);
    state = named(state, 2);

    let view = bulkOverviewView(state, { readingIds: NONE });
    expect(view.dockTitle).toBe("Samme for alle 2");
    expect(view.hang).toMatchObject({ label: "Hæng 2 trøjer op", enabled: false });

    state = applySharedCondition(applySharedSize(state, "m"), 8);
    view = bulkOverviewView(state, { readingIds: NONE });
    expect(view.hang.enabled).toBe(true);
    expect(view.hang.draftIds).toEqual([state.drafts[0]!.id, state.drafts[2]!.id]);
  });
});

describe("three season buttons", () => {
  const seasons = [
    { id: "a", label: "2020/21" },
    { id: "b", label: "2024/25" },
    { id: "c", label: "2022/23" },
    { id: "d", label: "2023/24" },
  ];

  it("starts at Vision's guess and goes back in time", () => {
    expect(seasonChoices(seasons, "d")).toEqual([
      { id: "d", label: "2023/24", short: "23/24", suggested: true },
      { id: "c", label: "2022/23", short: "22/23", suggested: false },
      { id: "a", label: "2020/21", short: "20/21", suggested: false },
    ]);
  });

  it("still offers three when the guess is the oldest", () => {
    expect(seasonChoices(seasons, "a").map((choice) => choice.id)).toEqual(["d", "c", "a"]);
  });

  it("without a guess offers only Vision's seasons, best first, and never the newest as a stand-in", () => {
    expect(seasonChoices(seasons, null)).toEqual([]);
    expect(seasonChoices(seasons, null, ["a", "c"]).map((choice) => choice.id)).toEqual(["a", "c"]);
    expect(seasonChoices(seasons, null, ["gone", "c"]).map((choice) => choice.id)).toEqual(["c"]);
  });

  it("answering settles the season and drops the pending guess for it", () => {
    let state = named(grouped(), 0, false);
    const draftId = state.drafts[0]!.id;
    const guess: VisionJobResponse = {
      jobId: "job",
      status: "ready",
      suggestions: { seasonId: "d", seasonLabel: "2023/24" },
    };
    const read: DraftIdentityRead = {
      key: identityRunKey(state.drafts[0]!),
      jobId: "job",
      suggestion: guess,
      applied: false,
      catalogMiss: false,
      catalogMissHint: null,
    };
    state = { ...state, drafts: [{ ...state.drafts[0]!, identityRead: read }] };

    state = answerDraftSeason(state, draftId, { id: "c", label: "2022/23" });

    expect(state.drafts[0]).toMatchObject({ seasonId: "c", seasonLabel: "2022/23" });
    expect(state.drafts[0]!.identityRead!.suggestion).toBeNull();
    expect(jerseyQuestion(state.drafts[0]!)).toBeNull();
  });
});

describe("one identity read per jersey", () => {
  function read(key: string): DraftIdentityRead {
    return {
      key,
      jobId: "job",
      suggestion: null,
      applied: true,
      catalogMiss: false,
      catalogMissHint: null,
    };
  }

  it("is not asked again for the same photos, and is once they change", () => {
    const state = grouped();
    const draft = { ...state.drafts[0]!, identityRead: read(identityRunKey(state.drafts[0]!)) };
    expect(nextQueuedIdentityDraft([draft, state.drafts[1]!], new Set())).toBe(state.drafts[1]);
    expect(isIdentityReadNeeded({ ...draft, photos: draft.photos.slice(1) })).toBe(true);
  });

  it("lets one screen claim a read while another waits for it", () => {
    let released = 0;
    const unsubscribe = subscribeIdentityReads(() => {
      released += 1;
    });
    const release = claimIdentityRead("jersey:photos");
    expect(release).not.toBeNull();
    expect(claimIdentityRead("jersey:photos")).toBeNull();
    release!();
    expect(released).toBe(1);
    claimIdentityRead("jersey:photos")!();
    unsubscribe();
  });
});

describe("hanging up the batch", () => {
  it("saves one jersey at a time and keeps going past one that fails", async () => {
    const order: string[] = [];
    const result = await hangUpJerseys({
      draftIds: ["a", "b", "c"],
      save: async (draftId) => {
        order.push(draftId);
        return { jerseyId: draftId === "b" ? null : `jersey-${draftId}`, offline: false };
      },
    });
    expect(order).toEqual(["a", "b", "c"]);
    expect(result).toEqual({
      saved: [
        { draftId: "a", jerseyId: "jersey-a" },
        { draftId: "c", jerseyId: "jersey-c" },
      ],
      failedIds: ["b"],
      offline: false,
    });
  });

  it("stops at once when there is no network", async () => {
    const order: string[] = [];
    const result = await hangUpJerseys({
      draftIds: ["a", "b"],
      save: async (draftId) => {
        order.push(draftId);
        return { jerseyId: null, offline: true };
      },
    });
    expect(order).toEqual(["a"]);
    expect(result).toEqual({ saved: [], failedIds: ["a", "b"], offline: true });
  });
});
