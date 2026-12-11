import type { Clock } from "../../src/clock.js";

export interface FakeClock extends Clock {
  set(time: Date): void;
  advance(milliseconds: number): void;
}

/** A clock that stands still until a test moves it. */
export function fakeClock(start: Date): FakeClock {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    set: (time) => {
      current = time.getTime();
    },
    advance: (milliseconds) => {
      current += milliseconds;
    },
  };
}
