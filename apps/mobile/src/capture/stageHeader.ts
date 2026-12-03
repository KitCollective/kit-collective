/**
 * The add flow's header (design-system Trøjerummet 6, Revision 2026-12-03 · Ét flow): one
 * progress bar for the whole flow, which never resets between beats, and a back button whose
 * meaning follows the work.
 */

/** The beats the bar knows. Beat 1 ("Valgt") needs no data, so it sits at the start of "prepare". */
export type FlowBeat = "prepare" | "sorting" | "reading" | "done";

export type FlowStep = {
  beat: FlowBeat;
  /** How much of this beat is done, in its own unit (photos ready, photos placed, rows read). */
  done: number;
  total: number;
};

/** Each beat's share of the bar, from the design lock's table. */
const BANDS: Record<FlowBeat, readonly [from: number, to: number]> = {
  prepare: [0, 0.4],
  sorting: [0.4, 0.55],
  reading: [0.55, 0.95],
  done: [1, 1],
};

/** The bar's fill, from 0 to 1. A beat with nothing counted yet stays at its start. */
export function flowFraction({ beat, done, total }: FlowStep): number {
  const [from, to] = BANDS[beat];
  const share = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  return from + (to - from) * share;
}

/**
 * Where the sorting screen is: sorting while photos still wait in the deck, then reading, counted
 * by the rows Vision has read.
 */
export function sortingFlowStep({
  placed,
  total,
  piles,
}: {
  placed: number;
  total: number;
  piles: readonly { reading: boolean }[];
}): FlowStep {
  if (placed < total) {
    return { beat: "sorting", done: placed, total };
  }
  return {
    beat: "reading",
    done: piles.filter((pile) => !pile.reading).length,
    total: piles.length,
  };
}

/**
 * What back does. While Vision works it is "Fortsæt i baggrunden": the Collector leaves and the
 * work goes on, with no confirm. On the finale there is nothing to go back to, so it fades away.
 */
export type HeaderBack = "background" | "close" | "hidden";

export function headerBack({ beat, working }: { beat: FlowBeat; working: boolean }): HeaderBack {
  if (beat === "done") {
    return "hidden";
  }
  return working ? "background" : "close";
}
