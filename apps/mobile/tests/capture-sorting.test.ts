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
import { growingPileId } from "../src/capture/groupingPrepare";
import { identityRunKey } from "../src/capture/identityDraftQueue";
import {
  identityReadWaits,
  sortingCloseLabel,
  sortingReadIds,
  sortingScreenShown,
  sortingView,
} from "../src/capture/sortingPiles";
import { buildTheme } from "../src/kit-theme/theme";
import { photoDeckStyle } from "../src/ui/photo-deck-style";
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
  it("leafs through every photo until the first jersey is found", () => {
    const view = sortingView(session(), { analyzing: true });

    expect(view.title).toBe("Finder dine trøjer");
    expect(view.line).toBe("Bladrer i 6 fotos");
    expect(view.counter).toBe("0 af 6");
    expect(view.piles).toEqual([]);
    expect(view.landing).toBeNull();
    expect(view.deck).toEqual(URIS);
  });

  it("counts the jerseys found in the title and the photos left under the bar", () => {
    const view = sortingView(recognised(session(), 0, 2), { analyzing: true });

    expect(view.title).toBe("1 trøje fundet");
    expect(view.line).toBe("4 fotos tilbage");
    expect(view.counter).toBe("2 af 6");
    expect(view.piles).toHaveLength(1);
    expect(view.piles[0]).toMatchObject({
      title: "Ukendt trøje",
      asks: "Vælg hold",
      meta: "2 fotos",
      season: null,
      crestName: null,
      photoUris: [URIS[0], URIS[1]],
    });
    expect(view.deck).toEqual(URIS.slice(2));
  });

  it("says every photo is sorted once none is left", () => {
    const view = sortingView(recognised(session(), 0, 6), { analyzing: true });

    expect(view.line).toBe("Alle 6 fotos er sorteret");
  });

  it("puts the newest jersey at the top and keeps a waiting one's photos in the deck", () => {
    const state = recognised(recognised(recognised(session(), 0, 2), 2, 3), 3, 4);
    const [first, second, third] = state.drafts.map((draft) => draft.id);

    const view = sortingView(state, {
      analyzing: true,
      landed: [second!, first!],
      playing: null,
    });

    expect(view.piles.map((pile) => pile.draftId)).toEqual([second, first]);
    expect(view.title).toBe("2 trøjer fundet");
    expect(view.deck).toEqual([...URIS.slice(4), URIS[3]]);
    expect(view.landing).toBeNull();
    expect(
      sortingView(state, { analyzing: true, landed: [first!], playing: third! }).landing?.draftId,
    ).toBe(third);
  });

  it("shows at most six photos in the deck", () => {
    const many = createCaptureSession(
      Array.from({ length: 20 }, (_, index) => `file:///photos/many-${index}.jpg`),
    );

    expect(sortingView(many, { analyzing: true }).deck).toHaveLength(6);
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

  it("keeps found jerseys that have not landed in the deck after sorting has ended", () => {
    const state = recognised(recognised(session(), 0, 2), 2, 3);
    const [first] = state.drafts.map((draft) => draft.id);

    const view = sortingView(state, { analyzing: false, landed: [], playing: null });

    expect(view.deck).toEqual(URIS.slice(0, 3));
    expect(view.title).toBe("Finder dine trøjer");
    expect(sortingView(state, { analyzing: false, landed: [first!] }).deck).toEqual([URIS[2]]);
  });

  it("empties the deck and says what was found once sorting has ended", () => {
    const view = sortingView(recognised(session(), 0, 2), { analyzing: false });

    expect(view.title).toBe("1 trøje fundet");
    expect(view.deck).toEqual([]);
  });
});

describe("a pile while Vision reads its jersey", () => {
  const one = () => recognised(session(), 0, 3);
  const reading = (state: CaptureSessionState) => new Set(state.drafts.map((draft) => draft.id));
  const named = (state: CaptureSessionState, seasonLabel: string | null): CaptureSessionState => ({
    ...state,
    drafts: state.drafts.map((draft) => ({ ...draft, clubLabel: "Arsenal", seasonLabel })),
  });

  it("says Læser trøjen with only the photo count until the side lands", () => {
    const state = one();

    expect(sortingView(state, { analyzing: true, reading: reading(state) }).piles[0]).toEqual(
      expect.objectContaining({
        title: "Læser trøjen",
        meta: "3 fotos",
        reading: true,
        crestName: null,
        season: null,
        seasonPending: false,
      }),
    );
  });

  it("names the side and says Finder sæson while the season is still on its way", () => {
    const state = named(one(), null);

    expect(sortingView(state, { analyzing: true, reading: reading(state) }).piles[0]).toEqual(
      expect.objectContaining({
        title: "Arsenal",
        reading: false,
        crestName: "Arsenal",
        season: "Finder sæson",
        seasonPending: true,
      }),
    );
  });

  it("shows the season once it has landed", () => {
    const state = named(one(), "11/12");

    expect(sortingView(state, { analyzing: true, reading: reading(state) }).piles[0]).toEqual(
      expect.objectContaining({ title: "Arsenal", season: "11/12", seasonPending: false }),
    );
  });

  it("says Ukendt trøje and Vælg hold when the read is over and found no side", () => {
    expect(sortingView(one(), { analyzing: true }).piles[0]).toEqual(
      expect.objectContaining({
        title: "Ukendt trøje",
        asks: "Vælg hold",
        reading: false,
        seasonPending: false,
      }),
    );
  });

  it("asks Vælg sæson when the read found the side but no season", () => {
    expect(sortingView(named(one(), null), { analyzing: true }).piles[0]).toEqual(
      expect.objectContaining({ title: "Arsenal", season: null, asks: "Vælg sæson" }),
    );
  });

  it("asks nothing while the jersey is still being read", () => {
    const state = one();

    expect(sortingView(state, { analyzing: true, reading: reading(state) }).piles[0]?.asks).toBe(
      null,
    );
  });
});

describe("identity reads while Vision is still sorting", () => {
  const twoPiles = () => recognised(recognised(session(), 0, 2), 2, 4);

  it("reads a placed pile at once and lets the pile that may still grow wait", () => {
    const state = twoPiles();
    const growing = growingPileId(state, { analyzing: true });
    const [placed, newest] = state.drafts;

    expect(growing).toBe(newest?.id);
    expect(identityReadWaits(placed!, growing)).toBe(false);
    expect(identityReadWaits(newest!, growing)).toBe(true);
    expect(identityReadWaits(newest!, growingPileId(state, { analyzing: false }))).toBe(false);
  });

  it("leaves a jersey alone that already has its club", () => {
    const state = twoPiles();
    const named = { ...state.drafts[0]!, clubId: "club-1", clubLabel: "Arsenal" };

    expect(identityReadWaits(named, null)).toBe(true);
  });

  it("says a pile is being read until its read has landed", () => {
    const state = twoPiles();
    const [first, second] = state.drafts;
    const settled = new Set([identityRunKey(second!)]);

    expect([
      ...sortingReadIds(state.drafts, {
        visionOn: true,
        settledKeys: settled,
        inFlightDraftIds: new Set<string>(),
      }),
    ]).toEqual([first?.id]);
    expect(
      sortingReadIds(state.drafts, {
        visionOn: false,
        settledKeys: new Set(),
        inFlightDraftIds: new Set<string>(),
      }).size,
    ).toBe(0);
  });

  it("keeps Finder sæson only while the read that found the side is still finishing", () => {
    const state = twoPiles();
    const named = state.drafts.map((draft) => ({
      ...draft,
      clubId: "club-1",
      clubLabel: "Arsenal",
    }));
    const input = { visionOn: true, settledKeys: new Set<string>() };

    expect([
      ...sortingReadIds(named, { ...input, inFlightDraftIds: new Set([named[0]!.id]) }),
    ]).toEqual([named[0]!.id]);
    expect(sortingReadIds(named, { ...input, inFlightDraftIds: new Set<string>() }).size).toBe(0);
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

  it("lands a side or season on a row in 160 ms and lets a new row rise in 180 ms", () => {
    const { land, row } = motion(false);

    expect(land).toEqual({ from: { opacity: 0 }, duration: 160 });
    expect(row?.duration).toBe(180);
  });

  it("switches side, season and new rows without animation under reduce motion", () => {
    const { land, row } = motion(true);

    expect(land).toBeNull();
    expect(row).toBeNull();
  });
});

describe("the deck on Gør fotos klar", () => {
  const deck = (reduceMotion: boolean) =>
    photoDeckStyle(buildTheme({ scheme: "light", reduceMotion }));

  it("lays each photo tilted at most 8° and lands it in 200 ms", () => {
    const style = deck(false);
    const tilts = [0, 1, 2, 3, 4, 5].map(style.tilt);

    expect(Math.max(...tilts.map(Math.abs))).toBeLessThanOrEqual(8);
    expect(style.lands(6)?.duration).toBe(200);
    expect(style.lands(6)?.from.transform).toContainEqual({ rotate: "8deg" });
    expect(style.lands(-4)?.from.transform).toContainEqual({ rotate: "-8deg" });
  });

  it("stands still under reduce motion", () => {
    const style = deck(true);

    expect([0, 1, 2].map(style.tilt)).toEqual([0, 0, 0]);
    expect(style.lands(6)).toBeNull();
  });
});
