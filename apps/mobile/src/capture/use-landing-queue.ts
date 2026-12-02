import { useCallback, useEffect, useState } from "react";
import {
  emptyLandingQueue,
  type LandingOptions,
  landingDuration,
  landingFinished,
  piecesFound,
} from "@/capture/landingQueue";

/** A landing that never reports back (screen left, animation cut) still ends after this. */
const LANDING_SLACK_MS = 600;

/**
 * Feeds the jerseys Vision has found into the landing queue and moves it on as each lands. The
 * piles are real the moment they are found; the queue only paces how they appear as rows.
 */
export function useLandingQueue(pileIds: readonly string[], options: LandingOptions) {
  const [queue, setQueue] = useState(() => emptyLandingQueue(pileIds));
  const { reduced, sorting } = options;
  const key = pileIds.join("|");

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for `pileIds`.
  useEffect(() => {
    setQueue((current) => piecesFound(current, pileIds, { reduced, sorting }));
  }, [key, reduced, sorting]);

  const playing = queue.playing;
  const landed = useCallback(
    (draftId: string) =>
      setQueue((current) =>
        current.playing?.draftId === draftId
          ? landingFinished(current, { reduced, sorting })
          : current,
      ),
    [reduced, sorting],
  );

  useEffect(() => {
    if (!playing) {
      return;
    }
    const timer = setTimeout(
      () => landed(playing.draftId),
      landingDuration(playing.mode) + LANDING_SLACK_MS,
    );
    return () => clearTimeout(timer);
  }, [landed, playing]);

  return { queue, landed };
}
