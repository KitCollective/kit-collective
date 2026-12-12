import { useEffect, useRef } from "react";

/** The clock and timers `scheduleAt` runs on. */
export type StageTimers<Handle> = {
  now: () => number;
  setTimeout: (run: () => void, ms: number) => Handle;
  clearTimeout: (handle: Handle) => void;
};

const systemTimers: StageTimers<ReturnType<typeof setTimeout>> = {
  now: () => Date.now(),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (handle) => clearTimeout(handle),
};

/**
 * Runs `run` once at `at` (ms since epoch), never before: a timer may wake up to a frame early,
 * and a beat ticked before its due time changes nothing and sets no new timer, so the stage would
 * stop there. Returns a cancel.
 */
export function scheduleAt<Handle>(
  at: number,
  run: () => void,
  timers: StageTimers<Handle>,
): () => void {
  let handle: Handle;
  const arm = () => {
    const left = at - timers.now();
    if (left <= 0) {
      run();
      return;
    }
    handle = timers.setTimeout(arm, Math.ceil(left));
  };
  handle = timers.setTimeout(arm, Math.max(0, Math.ceil(at - timers.now())));
  return () => timers.clearTimeout(handle);
}

/** Runs `run` at `at` (ms since epoch), once per `at`. Null waits. */
export function useAt(at: number | null, run: () => void) {
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    if (at === null) {
      return;
    }
    return scheduleAt(at, () => runRef.current(), systemTimers);
  }, [at]);
}
