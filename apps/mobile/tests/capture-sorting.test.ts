import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  addJerseyDraft,
  answerSortingCondition,
  applyGroupingSuggestion,
  createCaptureSession,
  selectDraftCondition,
} from "../src/capture/captureSession";
import type { CaptureSessionState } from "../src/capture/captureSessionTypes";
import { sortingCloseLabel, sortingScreenShown, sortingView } from "../src/capture/sortingPiles";
import { buildTheme } from "../src/kit-theme/theme";
import { pileRowStyle } from "../src/ui/pile-row-style";

const URIS = Array.from({ length: 6 }, (_, index) => `file:///photos/p-${index}.jpg`);

function session(): CaptureSessionState {
  return createCaptureSession(URIS);
}

/** Binds the photos from `from` to `to` into one jersey, as one grouping group does. */
function recognised(state: CaptureSessionState, from: number, to: number): CaptureSessionState {
  const photoIds = URIS.slice(from, to).map((uri) => state.photoIdByUri![uri]!);
  return applyGroupingSuggestion(state, { groups: [{ photoIds, confidence: 90 }] });
}

function conditions(state: CaptureSessionState) {
  return state.drafts.map((draft) => [draft.condition, draft.conditionSelected]);
}

describe("a condition answered while sorting", () => {
  it("is preselected on jerseys already in a pile and on the ones that form later", () => {
    const first = recognised(session(), 0, 2);
    const answered = answerSortingCondition(first, 7);
    const later = recognised(answered, 2, 4);

    expect(conditions(later)).toEqual([
      [7, true],
      [7, true],
    ]);
  });

  it("is preselected when it is answered before the first pile", () => {
    const later = recognised(answerSortingCondition(session(), 8), 0, 2);

    expect(conditions(later)).toEqual([[8, true]]);
  });

  it("follows the finger: a changed answer replaces the one before", () => {
    const answered = answerSortingCondition(recognised(session(), 0, 2), 7);

    expect(conditions(answerSortingCondition(answered, 9))).toEqual([[9, true]]);
  });

  it("leaves a condition the Collector chose on a jersey", () => {
    const first = recognised(session(), 0, 2);
    const chosen = selectDraftCondition(first, first.drafts[0]!.id, 4);
    const answered = answerSortingCondition(recognised(chosen, 2, 4), 7);

    expect(conditions(answered)).toEqual([
      [4, true],
      [7, true],
    ]);
  });

  it("preselects a jersey added by hand from the same photos", () => {
    const added = addJerseyDraft(answerSortingCondition(session(), 6));

    expect(added.drafts.at(-1)?.condition).toBe(6);
  });

  it("is kept on the phone with the session", () => {
    const store = readFileSync(
      join(__dirname, "../src/capture/captureSessionSqliteStore.ts"),
      "utf8",
    );
    const db = readFileSync(join(__dirname, "../src/drafts/db.ts"), "utf8");

    expect(store).toContain("sorting_condition");
    expect(db).toContain('ensureColumn("capture_session", "sorting_condition"');
  });
});

describe("piles while Vision sorts", () => {
  it("names the photo count until the first pile", () => {
    const view = sortingView(session(), { analyzing: true });

    expect(view.title).toBe("Sorterer 6 fotos");
    expect(view.counter).toBe("0 af 6");
    expect(view.piles).toEqual([]);
    expect(view.waitingUri).toBe(URIS[0]);
  });

  it("adds a pile as photos are recognised and moves them out of the waiting pile", () => {
    const view = sortingView(recognised(session(), 0, 2), { analyzing: true });

    expect(view.title).toBe("1 trøje indtil nu");
    expect(view.counter).toBe("2 af 6");
    expect(view.piles).toHaveLength(1);
    expect(view.piles[0]).toMatchObject({
      title: "Trøje 1",
      meta: "2 fotos",
      season: null,
      crestName: null,
      photoUris: [URIS[0], URIS[1]],
    });
    expect(view.waitingUri).toBe(URIS[2]);
  });

  it("names the club, player and season a pile already knows", () => {
    const state = recognised(session(), 0, 2);
    const named: CaptureSessionState = {
      ...state,
      drafts: state.drafts.map((draft) => ({
        ...draft,
        clubLabel: "Arsenal",
        playerName: "Henry",
        playerNumber: "12",
        seasonLabel: "11/12",
      })),
    };

    expect(sortingView(named, { analyzing: true }).piles[0]).toMatchObject({
      title: "Arsenal",
      meta: "Henry 12 · 2 fotos",
      season: "11/12",
      crestName: "Arsenal",
    });
  });

  it("drops the waiting pile and says what was found once sorting has ended", () => {
    const view = sortingView(recognised(session(), 0, 2), { analyzing: false });

    expect(view.title).toBe("1 trøje fundet");
    expect(view.waitingUri).toBeNull();
  });
});

describe("when the sorting screen is up", () => {
  const base = { analyzing: false, sortedHere: false, jerseyCount: 0, questionClosed: false };

  it("shows while Vision sorts", () => {
    expect(sortingScreenShown({ ...base, analyzing: true })).toBe(true);
  });

  it("stays until the condition question is closed, so it is not pulled from under a finger", () => {
    const done = { ...base, sortedHere: true, jerseyCount: 3 };

    expect(sortingScreenShown(done)).toBe(true);
    expect(sortingScreenShown({ ...done, questionClosed: true })).toBe(false);
  });

  it("does not show for a session that is already sorted, or where nothing was found", () => {
    expect(sortingScreenShown({ ...base, jerseyCount: 3 })).toBe(false);
    expect(sortingScreenShown({ ...base, sortedHere: true })).toBe(false);
  });

  it("offers Spring over until there is an answer and sorting has ended", () => {
    expect(sortingCloseLabel({ analyzing: true, condition: null })).toBe("Spring over");
    expect(sortingCloseLabel({ analyzing: true, condition: 7 })).toBeNull();
    expect(sortingCloseLabel({ analyzing: false, condition: null })).toBe("Spring over");
    expect(sortingCloseLabel({ analyzing: false, condition: 7 })).toBe("Færdig");
  });
});

describe("the sorting motion", () => {
  const motion = (reduceMotion: boolean) =>
    pileRowStyle(buildTheme({ scheme: "light", reduceMotion })).motion;

  it("moves the photo into its pile and fades the crest in 80 ms later", () => {
    const { photo, crest } = motion(false);

    expect(Object.keys(photo.from).sort()).toEqual(["opacity", "transform"]);
    expect(crest.delay).toBe(photo.duration + 80);
  });

  it("fades with no travel under reduce motion", () => {
    const { photo, crest } = motion(true);

    expect(photo.from).toEqual({ opacity: 0 });
    expect(crest.delay).toBe(80);
  });
});
