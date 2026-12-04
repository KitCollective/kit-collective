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
import { addRun } from "../../src/capture/hangBatch";
import {
  bestFind,
  countUp,
  type FinaleJersey,
  fanRest,
  finaleCard,
  finaleJerseys,
  finaleOutcome,
  finalePlan,
  finaleTiming,
  finaleView,
  unfinishedJerseys,
} from "../../src/capture/stage-finale-model";
import { buildTheme } from "../../src/kit-theme/theme";

const URIS = Array.from({ length: 7 }, (_, index) => `file:///photos/f-${index}.jpg`);
const SEASON = "11111111-1111-4111-8111-111111111111";

/** Four jerseys (2 + 2 + 1 + 1 photos) and one loose photo. */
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

function complete(state: CaptureSessionState, id: string, side: string, season: string) {
  let next = setDraftCatalogSide(state, id, { id: `club-${side}`, label: side, kind: "club" });
  next = setDraftSeason(next, id, SEASON, season);
  next = selectDraftKitType(next, id, "home");
  next = selectDraftSize(next, id, "m");
  return selectDraftCondition(next, id, 8);
}

const jersey = (key: string, extra: Partial<FinaleJersey> = {}): FinaleJersey => ({
  key,
  uri: `file:///${key}.jpg`,
  side: "Arsenal",
  seasonLabel: null,
  player: null,
  ...extra,
});

const none = { count: 0, first: null };

describe("finaleView: while the saves run", () => {
  it("says the jerseys are being hung, with no number and no buttons yet", () => {
    const view = finaleView({
      jerseys: [jersey("a"), jersey("b"), jersey("c")],
      outcome: null,
      unfinished: none,
      loose: 0,
    });
    expect(view.title).toBe("Hænger trøjerne op");
    expect(view.counter).toBe("3 trøjer gemmes…");
    expect(view.big).toBeNull();
    expect(view.buttons).toBeNull();
    expect(view.step).toEqual({ beat: "done", done: 1, total: 1 });
  });
});

describe("finaleView: once the saves have answered", () => {
  it("counts only the jerseys really saved, never the ones sent", () => {
    const view = finaleView({
      jerseys: [jersey("a"), jersey("b", { side: "Danmark" }), jersey("c")],
      outcome: { saved: ["a", "b"], failed: ["c"] },
      unfinished: none,
      loose: 0,
    });
    expect(view.title).toBe("2 trøjer hængt op");
    expect(view.big).toEqual({ count: 2, caption: "hængt op · 2 hold" });
    expect(view.counter).toBe("2 i samlingen · 1 kom ikke op");
    expect(view.buttons?.failed).toEqual({ label: "1 kom ikke op · Prøv igen" });
  });

  it("names the unfinished jerseys and the loose photos only when there are any", () => {
    const target = { key: "d", action: "season" as const };
    const view = finaleView({
      jerseys: [jersey("a")],
      outcome: { saved: ["a"], failed: [] },
      unfinished: { count: 2, first: target },
      loose: 1,
    });
    expect(view.counter).toBe("1 i samlingen · 2 mangler");
    expect(view.buttons?.see).toBe("Se trøjerne");
    expect(view.buttons?.rest).toEqual({ label: "2 mangler · gør dem færdige", target });
    expect(view.buttons?.loose).toEqual({ label: "1 foto uden trøje" });
    expect(view.buttons?.failed).toBeNull();

    const clean = finaleView({
      jerseys: [jersey("a")],
      outcome: { saved: ["a"], failed: [] },
      unfinished: none,
      loose: 0,
    });
    expect(clean.buttons?.rest).toBeNull();
    expect(clean.buttons?.loose).toBeNull();
    expect(clean.counter).toBe("1 i samlingen");
  });

  it("says so in its own words when none got up", () => {
    const view = finaleView({
      jerseys: [jersey("a")],
      outcome: { saved: [], failed: ["a"] },
      unfinished: none,
      loose: 0,
    });
    expect(view.title).toBe("Ingen trøjer kom op");
    expect(view.big?.count).toBe(0);
    expect(view.fan).toEqual([]);
    expect(view.best).toBeNull();
  });

  it("fans out at most three saved jerseys, in the order they gathered", () => {
    const view = finaleView({
      jerseys: ["a", "b", "c", "d", "e"].map((key) => jersey(key)),
      outcome: { saved: ["a", "c", "d", "e"], failed: ["b"] },
      unfinished: none,
      loose: 0,
    });
    expect(view.fan).toEqual(["a", "c", "d"]);
  });
});

describe("bestFind: the oldest known season, else a player print, else none", () => {
  it("picks the oldest season among the saved jerseys", () => {
    const best = bestFind([
      jersey("a", { seasonLabel: "2011/12" }),
      jersey("b", { side: "Argentina", seasonLabel: "2010/11" }),
      jersey("c"),
    ]);
    expect(best).toEqual({
      key: "b",
      heading: "Ældste trøje",
      label: "Argentina 2010/11",
      uri: "file:///b.jpg",
    });
  });

  it("falls back to a player print when no season is known", () => {
    const best = bestFind([jersey("a"), jersey("b", { side: "Danmark", player: "Bendtner 11" })]);
    expect(best?.heading).toBe("Med spillertryk");
    expect(best?.label).toBe("Danmark · Bendtner 11");
  });

  it("has no highlight without a season or a print", () => {
    expect(bestFind([jersey("a"), jersey("b")])).toBeNull();
  });
});

describe("finaleJerseys and unfinishedJerseys: what the tap sent and what it left", () => {
  it("draws each sent jersey by its front photo, side, season and print, in the given order", () => {
    let state = grouped();
    const [a, b] = ids(state);
    state = complete(complete(state, a, "Arsenal", "2011/12"), b, "Danmark", "2007/08");
    state = updateDraft(state, b, (draft) => ({
      ...draft,
      playerName: "Bendtner",
      playerNumber: "11",
    }));
    expect(finaleJerseys(state, [b, a])).toEqual([
      {
        key: b,
        uri: URIS[3],
        side: "Danmark",
        seasonLabel: "2007/08",
        player: "Bendtner 11",
      },
      { key: a, uri: URIS[0], side: "Arsenal", seasonLabel: "2011/12", player: null },
    ]);
  });

  it("counts every jersey with photos that was not sent, and opens the first where it is answered", () => {
    let state = grouped();
    const [a, b, c, d] = ids(state);
    state = complete(state, a, "Arsenal", "2011/12");
    // b knows its side but not its season: the season check answers it.
    state = setDraftCatalogSide(state, b, { id: "club-dk", label: "Danmark", kind: "club" });
    const left = unfinishedJerseys(state, new Set([a]));
    expect(left.count).toBe(3);
    expect(left.first).toEqual({ key: b, action: "season" });
    // Without a side, Confirm answers it.
    expect(unfinishedJerseys(state, new Set([a, b])).first).toEqual({ key: c, action: "side" });
    expect(unfinishedJerseys(state, new Set([a, b, c, d]))).toEqual({ count: 0, first: null });
    expect(unfinishedJerseys(null, new Set())).toEqual({ count: 0, first: null });
  });
});

describe("finaleOutcome: the number waits for every save of the run", () => {
  it("is null while a run is going, then names the saved and the failed jerseys", () => {
    let state = grouped();
    const [a, b] = ids(state);
    state = complete(complete(state, a, "Arsenal", "2011/12"), b, "Chelsea", "2011/12");
    const drafts = state.drafts.filter((draft) => draft.id === a || draft.id === b);
    const batch = addRun(null, drafts, {
      saved: [{ draftId: a, jerseyId: "j-a" }],
      failedIds: [b],
      offline: false,
    });
    expect(finaleOutcome(batch, true)).toBeNull();
    expect(finaleOutcome(null, false)).toBeNull();
    expect(finaleOutcome(batch, false)).toEqual({ saved: [a], failed: [b] });
  });
});

describe("finalePlan: rows let go bottom-up, the photos gather, the fan waits", () => {
  const timing = finaleTiming(buildTheme({ scheme: "light", reduceMotion: false }).motion);

  it("lets the bottom row go first", () => {
    const plan = finalePlan(3, 2, timing);
    expect(plan.letGoAt).toEqual([2 * timing.letGoStep, timing.letGoStep, 0]);
    expect(plan.letGoEnds).toBe(2 * timing.letGoStep + timing.letGo);
  });

  it("starts every gather within its budget and fans out only after a rest", () => {
    const plan = finalePlan(40, 40, timing);
    expect(plan.gatherAt[0]).toBe(0);
    expect(plan.gatherAt[39]).toBeLessThanOrEqual(1200);
    expect(plan.gatherEnds).toBe((plan.gatherAt[39] ?? 0) + timing.gather + timing.settle);
    expect(plan.fanFrom).toBe(Math.max(plan.gatherEnds, plan.letGoEnds) + timing.hold);
  });

  it("keeps every move within the beat-5 cap and the fan as the one spring with overshoot", () => {
    for (const move of [
      timing.letGo,
      timing.gather,
      timing.settle,
      timing.numberRise,
      timing.best,
    ]) {
      expect(move).toBeLessThanOrEqual(700);
    }
    expect(timing.fan.dampingRatio).toBe(0.8);
    expect(timing.fan.duration).toBeLessThanOrEqual(700);
  });

  it("moves nothing with reduce motion: no stagger, no gather, no hold", () => {
    const reduced = finaleTiming(buildTheme({ scheme: "light", reduceMotion: true }).motion);
    const plan = finalePlan(3, 2, reduced);
    expect(plan.letGoAt).toEqual([0, 0, 0]);
    expect(plan.gatherAt).toEqual([0, 0]);
    expect(plan.fanFrom).toBe(0);
    expect(reduced.fan.dampingRatio).toBe(1);
  });
});

describe("countUp: the big number lands on what was saved", () => {
  it("climbs in whole numbers without going back, and ends on the total", () => {
    const values = Array.from({ length: 15 }, (_, step) => countUp(step * 50, 0, 7, 700));
    expect(values[0]).toBe(0);
    expect(values[values.length - 1]).toBe(7);
    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]).toBeGreaterThanOrEqual(values[index - 1] ?? 0);
      expect(Number.isInteger(values[index])).toBe(true);
    }
  });

  it("goes on from where it stood after a retry, and jumps to the end when skipped", () => {
    expect(countUp(0, 5, 7, 700)).toBe(5);
    expect(countUp(700, 5, 7, 700)).toBe(7);
    expect(countUp(10, 0, 7, 0)).toBe(7);
  });
});

describe("the fan stays on screen", () => {
  const theme = buildTheme({ scheme: "light", reduceMotion: false });
  const tokenWidth = theme.size.rowTall * 2;

  /** Half the horizontal reach of a card turned `rotate` degrees about its centre. */
  function halfReach(width: number, height: number, rotate: number) {
    const turn = (Math.abs(rotate) * Math.PI) / 180;
    return (width * Math.cos(turn) + height * Math.sin(turn)) / 2;
  }

  it.each([320, 375, 390, 402, 440])("on a %i pt wide screen, with the hero centred", (screen) => {
    const card = finaleCard(tokenWidth, screen);
    const height = card / theme.size.tileAspect;
    const centre = screen / 2;
    for (const index of [0, 1, 2]) {
      const rest = fanRest(index, height, screen);
      const half = halfReach(card * rest.scale, height * rest.scale, rest.rotate);
      expect(centre + rest.x - half).toBeGreaterThanOrEqual(theme.space.sm);
      expect(centre + rest.x + half).toBeLessThanOrEqual(screen - theme.space.sm);
    }
    expect(fanRest(0, height, screen)).toEqual({ x: 0, y: 0, rotate: 0, scale: 1 });
  });

  it("puts the side cards out to either side, tilted away from the hero", () => {
    const left = fanRest(1, 150, 390);
    const right = fanRest(2, 150, 390);
    expect(left.x).toBeLessThan(0);
    expect(right.x).toBe(-left.x);
    expect(left.rotate).toBe(-right.rotate);
    expect(left.rotate).toBeLessThan(0);
    expect(left.scale).toBeLessThan(1);
  });
});
