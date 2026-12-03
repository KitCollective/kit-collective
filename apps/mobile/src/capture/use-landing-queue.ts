import { useCallback, useEffect, useRef, useState } from "react";
import {
  emptyLandingQueue,
  HERO_WAIT_MS,
  type LandingOptions,
  landingDuration,
  landingFinished,
  piecesFound,
  waitsForHero,
} from "@/capture/landingQueue";

/** A landing that never reports back (screen left, animation cut) still ends after this. */
const LANDING_SLACK_MS = 600;

/**
 * Feeds the jerseys Vision has found into the landing queue and moves it on as each lands. The
 * piles are real the moment they are found; the queue only paces how they appear as rows.
 */
export function useLandingQueue(
  pileIds: readonly string[],
  input: Omit<LandingOptions, "heroWaitOver">,
) {
  const [queue, setQueue] = useState(() => emptyLandingQueue(pileIds));
  const [heroWaitOver, setHeroWaitOver] = useState(false);
  const { reduced, sorting, reading } = input;
  const key = pileIds.join("|");
  const readingKey = [...reading].sort().join("|");

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` and `readingKey` stand for `pileIds` and `reading`.
  useEffect(() => {
    setQueue((current) =>
      piecesFound(current, pileIds, { reduced, sorting, reading, heroWaitOver }),
    );
  }, [key, readingKey, reduced, sorting, heroWaitOver]);

  // The first jersey waits for its read, but not for long: a slow read must not hold the run.
  const holding =
    queue.waiting.length > 0 && waitsForHero(queue, { reduced, sorting, reading, heroWaitOver });
  useEffect(() => {
    if (!holding) {
      return;
    }
    const timer = setTimeout(() => setHeroWaitOver(true), HERO_WAIT_MS);
    return () => clearTimeout(timer);
  }, [holding]);

  // Read when a landing ends, so a new `reading` set each render does not restart the timer.
  const optionsRef = useRef<LandingOptions>({ reduced, sorting, reading, heroWaitOver });
  optionsRef.current = { reduced, sorting, reading, heroWaitOver };
  const playing = queue.playing;
  const landed = useCallback(
    (draftId: string) =>
      setQueue((current) =>
        current.playing?.draftId === draftId
          ? landingFinished(current, optionsRef.current)
          : current,
      ),
    [],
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
