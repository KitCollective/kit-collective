import { describe, expect, it } from "vitest";
import {
  applyGroupingSuggestion,
  createCaptureSession,
  selectDraftCondition,
  selectDraftKitType,
  selectDraftSize,
  setDraftCatalogSide,
  setDraftSeason,
  updateDraft,
} from "../../src/capture/captureSession";
import type { CaptureSessionState } from "../../src/capture/captureSessionTypes";
import {
  rowActionPlace,
  rowEvents,
  rowFlights,
  stageRowsView,
  suggestionPicks,
} from "../../src/capture/stage-rows-model";
import { stageTiming } from "../../src/capture/stageBeats";
import type { Landing } from "../../src/capture/stageChoreographer";
import { buildTheme } from "../../src/kit-theme/theme";

const URIS = Array.from({ length: 7 }, (_, index) => `file:///photos/r-${index}.jpg`);
const SEASON_A = "11111111-1111-4111-8111-111111111111";
const SEASON_B = "22222222-2222-4222-8222-222222222222";
const SEASON_C = "33333333-3333-4333-8333-333333333333";

/** Four jerseys (2 + 2 + 1 + 1 photos) and one loose photo, nothing read yet. */
function grouped(): CaptureSessionState {
  const base = createCaptureSession(URIS);
  const idOf = (index: number) => base.photoIdByUri?.[URIS[index] ?? ""] ?? "";
  return applyGroupingSuggestion(
    base,
    {
      groups: [
        { photoIds: [idOf(0), idOf(1)], confidence: 90 },
        { photoIds: [idOf(3), idOf(4)], confidence: 90 },
        { photoIds: [idOf(5)], confidence: 90 },
        { photoIds: [idOf(6)], confidence: 90 },
      ],
    },
    {},
  );
}

function ids(state: CaptureSessionState): [string, string, string, string] {
  const [a, b, c, d] = state.drafts.filter((draft) => draft.photos.length > 0);
  if (!a || !b || !c || !d) {
    throw new Error("expected four jerseys");
  }
  return [a.id, b.id, c.id, d.id];
}

/** Side, season, type, size and condition: a jersey that can be hung up. */
function complete(state: CaptureSessionState, id: string, side = "Arsenal") {
  let next = setDraftCatalogSide(state, id, { id: `club-${side}`, label: side, kind: "club" });
  next = setDraftSeason(next, id, SEASON_A, "2011/12");
  next = selectDraftKitType(next, id, "home");
  next = selectDraftSize(next, id, "m");
  return selectDraftCondition(next, id, 8);
}

const read = (key: string): Landing<string> => ({ key, outcome: "read", value: key, at: 0 });
const unknown = (key: string): Landing<string> => ({ key, outcome: "unknown", at: 0 });

function view(
  state: CaptureSessionState,
  landed: readonly Landing<string>[],
  extra: Partial<Parameters<typeof stageRowsView>[1]> = {},
) {
  return stageRowsView(state, {
    keys: ids(state),
    landed,
    loose: state.unboundUris,
    failedUris: [],
    ...extra,
  });
}

describe("stageRowsView: stacks become rows in place, without reordering", () => {
  it("keeps the stacks' order however the reads land", () => {
    const state = grouped();
    const [a, b, c, d] = ids(state);
    const rows = view(complete(state, c), [read(c)]).rows;
    expect(rows.map((row) => row.key)).toEqual([a, b, c, d]);
  });

  it("shows a row as being read until its answer has landed, even when the draft knows more", () => {
    const state = grouped();
    const [a] = ids(state);
    const row = view(complete(state, a), []).rows[0];
    expect(row?.state).toBe("reading");
    expect(row?.title).toBe("Læser trøjen");
    expect(row?.crest).toBeNull();
    expect(row?.meta).toBe("2 fotos");
  });

  it("resolves a row where it stands once its read lands: crest, side and short season", () => {
    const state = grouped();
    const [a] = ids(state);
    const row = view(complete(state, a), [read(a)]).rows[0];
    expect(row?.state).toBe("ready");
    expect(row?.title).toBe("Arsenal");
    expect(row?.crest).toEqual({ name: "Arsenal", path: "/v1/collection/marks/club/club-Arsenal" });
    expect(row?.season).toBe("11/12");
    expect(row?.suggestions).toBeNull();
  });
});

describe("stageRowsView: doubtful rows suggest inline, none preselected", () => {
  it("offers Vision's seasons for a jersey with a side and no season", () => {
    let state = grouped();
    const [a] = ids(state);
    state = setDraftCatalogSide(state, a, { id: "club-dk", label: "Danmark", kind: "club" });
    state = updateDraft(state, a, (draft) => ({
      ...draft,
      identityRead: {
        key: "k",
        jobId: null,
        suggestion: null,
        applied: true,
        catalogMiss: false,
        catalogMissHint: null,
        seasonOffer: {
          sideId: "club-dk",
          seasons: [
            { seasonId: SEASON_B, label: "2006/07" },
            { seasonId: SEASON_C, label: "2007/08" },
          ],
        },
      },
    }));
    const row = view(state, [read(a)]).rows[0];
    expect(row?.state).toBe("season");
    expect(row?.title).toBe("Danmark · hvilken sæson?");
    expect(row?.suggestions).toEqual({
      kind: "season",
      options: [
        { id: SEASON_B, label: "2006/07", short: "06/07" },
        { id: SEASON_C, label: "2007/08", short: "07/08" },
      ],
    });
    expect(row?.action).toBe("season");
  });

  it("puts Vision's own season guess first and never offers more than three", () => {
    let state = grouped();
    const [a] = ids(state);
    state = setDraftCatalogSide(state, a, { id: "club-dk", label: "Danmark", kind: "club" });
    state = updateDraft(state, a, (draft) => ({
      ...draft,
      identityRead: {
        key: "k",
        jobId: "job",
        suggestion: {
          jobId: "44444444-4444-4444-8444-444444444444",
          status: "ready",
          suggestions: { seasonId: SEASON_A, seasonLabel: "2005/06" },
        },
        applied: false,
        catalogMiss: false,
        catalogMissHint: null,
        seasonOffer: {
          sideId: "club-dk",
          seasons: [
            { seasonId: SEASON_B, label: "2006/07" },
            { seasonId: SEASON_A, label: "2005/06" },
            { seasonId: SEASON_C, label: "2007/08" },
            { seasonId: "55555555-5555-4555-8555-555555555555", label: "2008/09" },
          ],
        },
      },
    }));
    const options = view(state, [read(a)]).rows[0]?.suggestions?.options ?? [];
    expect(options.map((option) => option.label)).toEqual(["2005/06", "2006/07", "2007/08"]);
  });

  it("ignores a season offer made for another side", () => {
    let state = grouped();
    const [a] = ids(state);
    state = setDraftCatalogSide(state, a, { id: "club-dk", label: "Danmark", kind: "club" });
    state = updateDraft(state, a, (draft) => ({
      ...draft,
      identityRead: {
        key: "k",
        jobId: null,
        suggestion: null,
        applied: true,
        catalogMiss: false,
        catalogMissHint: null,
        seasonOffer: { sideId: "club-other", seasons: [{ seasonId: SEASON_B, label: "2006/07" }] },
      },
    }));
    const row = view(state, [read(a)]).rows[0];
    expect(row?.state).toBe("season");
    expect(row?.suggestions).toBeNull();
    expect(row?.action).toBe("season");
  });

  it("suggests kit types for a jersey whose type is open, Vision's guess first", () => {
    let state = grouped();
    const [a] = ids(state);
    state = setDraftCatalogSide(state, a, { id: "club-a", label: "Arsenal", kind: "club" });
    state = setDraftSeason(state, a, SEASON_A, "2011/12");
    state = updateDraft(state, a, (draft) => ({
      ...draft,
      identityRead: {
        key: "k",
        jobId: "job",
        suggestion: {
          jobId: "44444444-4444-4444-8444-444444444444",
          status: "ready",
          suggestions: { type: "third" },
        },
        applied: false,
        catalogMiss: false,
        catalogMissHint: null,
      },
    }));
    const row = view(state, [read(a)]).rows[0];
    expect(row?.state).toBe("type");
    expect(row?.title).toBe("Arsenal · hvilken type?");
    expect(row?.suggestions).toEqual({
      kind: "type",
      options: [
        { id: "third", label: "Tredje", short: "Tredje" },
        { id: "home", label: "Hjemme", short: "Hjemme" },
        { id: "away", label: "Ude", short: "Ude" },
      ],
    });
  });
});

describe("stageRowsView: unknown and unfinished rows", () => {
  it("lands a failed read as 'Ukendt trøje' that asks for a side", () => {
    const state = grouped();
    const [, , c] = ids(state);
    const row = view(state, [unknown(c)]).rows[2];
    expect(row?.state).toBe("unknown");
    expect(row?.title).toBe("Ukendt trøje");
    expect(row?.meta).toBe("1 foto · vælg hold");
    expect(row?.crest).toBeNull();
    expect(row?.action).toBe("side");
  });

  it("names an unknown jersey once the Collector has given it a side", () => {
    const state = grouped();
    const [, , c] = ids(state);
    const named = setDraftCatalogSide(state, c, { id: "club-x", label: "Brøndby", kind: "club" });
    expect(view(named, [unknown(c)]).rows[2]?.title).toBe("Brøndby · hvilken sæson?");
  });

  it("asks size and condition from a row that has everything else", () => {
    let state = grouped();
    const [a] = ids(state);
    state = setDraftCatalogSide(state, a, { id: "club-a", label: "Arsenal", kind: "club" });
    state = setDraftSeason(state, a, SEASON_A, "2011/12");
    state = selectDraftKitType(state, a, "home");
    const row = view(state, [read(a)]).rows[0];
    expect(row?.state).toBe("details");
    expect(row?.action).toBe("details");
    expect(row?.title).toBe("Arsenal");
  });

  it("answers 'vælg hold' in the club picker over the rows, not on Bekræft", () => {
    expect(rowActionPlace("side")).toEqual({ kind: "sidePicker" });
    expect(rowActionPlace("season")).toEqual({ kind: "route", pathname: "/(capture)/check" });
    expect(rowActionPlace("piles")).toEqual({ kind: "route", pathname: "/(capture)/piles" });
  });

  it("sends a pile Vision was unsure of to the pile check", () => {
    const start = grouped();
    const [a] = ids(start);
    const state = updateDraft(complete(start, a), a, (draft) => ({ ...draft, needsCheck: true }));
    expect(view(state, [read(a)]).rows[0]?.action).toBe("piles");
  });
});

describe("stageRowsView: the rows under the jerseys", () => {
  it("lists the photos without a jersey on their own row", () => {
    const state = grouped();
    const loose = view(state, []).loose;
    expect(loose?.title).toBe("1 foto uden trøje");
    expect(loose?.uris).toEqual([URIS[2]]);
  });

  it("has no loose row when every photo is on a jersey", () => {
    expect(view(grouped(), [], { loose: [] }).loose).toBeNull();
  });

  it("shows the photos that did not upload with Prøv igen", () => {
    const failed = view(grouped(), [], { failedUris: [URIS[2] ?? ""] }).failed;
    expect(failed?.title).toBe("1 foto blev ikke uploadet");
    expect(failed?.pill).toBe("Prøv igen");
  });
});

describe("stageRowsView: Hæng N trøjer op counts what can be saved", () => {
  it("counts only landed rows that can be saved", () => {
    let state = grouped();
    const [a, b, c] = ids(state);
    state = complete(complete(complete(state, a), b, "Chelsea"), c, "Ajax");
    const hang = view(state, [read(a), read(b)]).hang;
    expect(hang).toEqual({ count: 2, enabled: true, label: "Hæng 2 trøjer op", draftIds: [a, b] });
  });

  it("is disabled with its own words while nothing is ready", () => {
    const hang = view(grouped(), []).hang;
    expect(hang).toEqual({
      count: 0,
      enabled: false,
      label: "Ingen trøjer er klar endnu",
      draftIds: [],
    });
  });

  it("hangs the ready jerseys while another still misses size or condition (spec story 11)", () => {
    let state = grouped();
    const [a, b] = ids(state);
    state = complete(state, a);
    state = setDraftCatalogSide(state, b, { id: "club-b", label: "Chelsea", kind: "club" });
    state = setDraftSeason(state, b, SEASON_A, "2011/12");
    state = selectDraftKitType(state, b, "home");
    const hang = view(state, [read(a), read(b)]).hang;
    expect(hang).toEqual({ count: 1, enabled: true, label: "Hæng 1 trøje op", draftIds: [a] });
  });
});

describe("stageRowsView: header", () => {
  it("reads 'Læser dine trøjer' and counts rows read and sides found", () => {
    let state = grouped();
    const [a, b, c] = ids(state);
    state = complete(complete(state, a), b);
    const text = view(state, [read(a), read(b), unknown(c)]);
    expect(text.title).toBe("Læser dine trøjer");
    expect(text.counter).toBe("3 af 4 · 1 hold");
    expect(text.step).toEqual({ beat: "reading", done: 3, total: 4 });
  });
});

describe("rowEvents: what the backend has answered, for the choreographer", () => {
  it("answers a jersey with a side, fails a settled one without, and waits on the rest", () => {
    let state = grouped();
    const [a, b, c] = ids(state);
    state = complete(state, a);
    const events = rowEvents(state.drafts, {
      keys: [a, b, c],
      reading: new Set([b]),
      done: false,
    });
    expect(events).toEqual([
      { type: "answer", key: a, value: "Arsenal" },
      { type: "failed", key: c },
    ]);
  });

  it("says done once nothing is being read", () => {
    const state = grouped();
    const [a] = ids(state);
    const events = rowEvents(state.drafts, { keys: [a], reading: new Set(), done: true });
    expect(events.at(-1)).toEqual({ type: "done" });
  });
});

describe("rowFlights: each stack's photos move to its row, top row first", () => {
  const motion = buildTheme({ scheme: "light", reduceMotion: false }).motion;
  const timing = stageTiming(motion);

  it("staggers the rows and keeps every move within 350 ms", () => {
    const plan = rowFlights(4, timing);
    expect(plan.startAt).toEqual([0, 180, 360, 540]);
    expect(plan.move).toBeLessThanOrEqual(350);
    expect(plan.endsAt).toBe(540 + plan.move);
  });

  it("fits many rows within the same budget", () => {
    const plan = rowFlights(40, timing);
    expect(plan.startAt.at(-1)).toBeLessThanOrEqual(1200);
  });

  it("does not move under reduce motion: rows fade in at once", () => {
    const reduced = stageTiming(buildTheme({ scheme: "light", reduceMotion: true }).motion);
    expect(rowFlights(3, reduced).startAt).toEqual([0, 0, 0]);
  });
});

describe("suggestionPicks: each suggestion knows what it answers", () => {
  it("tags season and kit-type options with their kind, and has none without suggestions", () => {
    expect(suggestionPicks(null)).toEqual([]);
    const option = { id: "home" as const, label: "Hjemme", short: "Hjemme" };
    expect(suggestionPicks({ kind: "type", options: [option] })).toEqual([
      { kind: "type", option },
    ]);
  });
});
