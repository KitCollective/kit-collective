import type { CollectionJersey, JerseyVisibility } from "@kit/api-contract";

export type VisibilityChoices = {
  /** The step the server holds, set when the jersey is loaded. */
  loaded: (step: JerseyVisibility) => void;
  /** A tap on a step. Resolves when that choice has been saved, skipped or has failed. */
  choose: (step: JerseyVisibility) => Promise<void>;
};

/**
 * A tap chooses and saves (docs/design-system.md, Changes 2026-12-01): the control shows the
 * new step at once, and goes back to the step the server holds when the save fails.
 *
 * Saves run one at a time, in the order of the taps, and a tap made while a save is under way
 * is never lost: only the latest choice is saved after it, in one request.
 */
export function createVisibilityChoices(input: {
  save: (to: JerseyVisibility) => Promise<CollectionJersey>;
  show: (step: JerseyVisibility) => void;
  onSaved: (jersey: CollectionJersey, change: { opened: boolean }) => void;
  onFailed: () => void;
}): VisibilityChoices {
  const { save, show, onSaved, onFailed } = input;
  let confirmed: JerseyVisibility | null = null;
  let wanted: JerseyVisibility | null = null;
  let running: Promise<void> | null = null;

  const run = async () => {
    while (wanted !== null && wanted !== confirmed) {
      const to = wanted;
      try {
        const jersey = await save(to);
        const opened = to === "open_for_bids" && confirmed !== "open_for_bids";
        confirmed = to;
        onSaved(jersey, { opened });
      } catch {
        // A newer choice is still waiting: it is saved next and decides what is shown.
        if (wanted === to) {
          wanted = confirmed;
          if (confirmed !== null) {
            show(confirmed);
          }
        }
        onFailed();
      }
    }
  };

  return {
    loaded: (step) => {
      confirmed = step;
      if (running === null) {
        wanted = step;
      }
    },
    choose: (step) => {
      wanted = step;
      show(step);
      if (running === null) {
        running = run().finally(() => {
          running = null;
        });
      }
      return running;
    },
  };
}
