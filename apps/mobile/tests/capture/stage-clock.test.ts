import { describe, expect, it } from "vitest";
import { type StageTimers, scheduleAt } from "../../src/capture/stage-clock";
import { pickedFlights, stageTiming } from "../../src/capture/stageBeats";
import {
  type Beat,
  beatEndsAt,
  beginBeat,
  nextChangeAt,
  receive,
  tick,
} from "../../src/capture/stageChoreographer";
import { buildTheme } from "../../src/kit-theme/theme";

const FRAME_MS = 16;

/**
 * A clock whose timers wake on display frames, as React Native's do: a timer shorter than a frame
 * wakes on the next frame, a longer one on the frame its due time falls in, so it may wake up to a
 * frame before it is due.
 */
function frameTimers() {
  let now = 1_000_000;
  let nextId = 0;
  const pending = new Map<number, { wakeAt: number; run: () => void }>();
  const timers: StageTimers<number> = {
    now: () => now,
    setTimeout: (run, ms) => {
      const id = nextId++;
      const wakeAt =
        ms < FRAME_MS
          ? (Math.floor(now / FRAME_MS) + 1) * FRAME_MS
          : Math.max(now, Math.floor((now + ms) / FRAME_MS) * FRAME_MS);
      pending.set(id, { wakeAt, run });
      return id;
    },
    clearTimeout: (handle) => {
      pending.delete(handle);
    },
  };
  /** Runs the timers in order until none is left or `until` is reached. */
  function runUntil(until: number) {
    for (;;) {
      const [id, timer] = [...pending.entries()].sort((a, b) => a[1].wakeAt - b[1].wakeAt)[0] ?? [];
      if (id === undefined || timer === undefined || timer.wakeAt > until) {
        now = until;
        return;
      }
      pending.delete(id);
      now = timer.wakeAt;
      timer.run();
    }
  }
  return { timers, runUntil, now: () => now };
}

describe("the stage clock: a beat's timer never runs before its beat is due", () => {
  it("runs once its time has come, even when the timer wakes a frame early", () => {
    const clock = frameTimers();
    const start = clock.now();
    const ranAt: number[] = [];
    scheduleAt(start + 30, () => ranAt.push(clock.now()), clock.timers);

    clock.runUntil(start + 1000);

    expect(ranAt).toHaveLength(1);
    expect(ranAt[0]).toBeGreaterThanOrEqual(start + 30);
  });

  it("runs nothing once cancelled", () => {
    const clock = frameTimers();
    let ran = false;
    const cancel = scheduleAt(
      clock.now() + 30,
      () => {
        ran = true;
      },
      clock.timers,
    );
    cancel();

    clock.runUntil(clock.now() + 1000);

    expect(ran).toBe(false);
  });

  it("beat 1 with 100 photos counts to 100 of 100 and may hand over, driven as the stage drives it", () => {
    const clock = frameTimers();
    const timing = stageTiming(buildTheme({ scheme: "light", reduceMotion: false }).motion);
    const total = 100;
    const picked = pickedFlights(total, timing);
    const start = clock.now();
    let beat: Beat<never> = beginBeat<never>(
      { floorMs: timing.stagger, budgetMs: picked.endsAt, minOnScreenMs: 0, cycleMs: null },
      start,
      { total },
    );
    // As `useMeteredBeat` does: one timer per due time; a tick that changes nothing re-renders
    // nothing, so it sets no new timer.
    let armed: { at: number; cancel: () => void } | null = null;
    const render = () => {
      const at = nextChangeAt(beat);
      if (at === armed?.at) {
        return;
      }
      armed?.cancel();
      armed = at === null ? null : { at, cancel: scheduleAt(at, onDue, clock.timers) };
    };
    const commit = (next: Beat<never>) => {
      if (next !== beat) {
        beat = next;
        render();
      }
    };
    const onDue = () => commit(tick(beat, clock.now()));
    render();
    scheduleAt(
      start + (picked.flyAt[0] ?? 0) + timing.fly,
      () =>
        commit(receive(beat, [{ type: "progress", count: total }, { type: "done" }], clock.now())),
      clock.timers,
    );

    clock.runUntil(start + 10 * 60 * 1000);

    expect(beat.count).toBe(100);
    expect(beatEndsAt(beat)).not.toBeNull();
  });
});
