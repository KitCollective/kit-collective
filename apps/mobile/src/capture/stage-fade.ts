import {
  ReduceMotion,
  type WithTimingConfig,
  withDelay,
  withTiming,
} from "react-native-reanimated";

/**
 * An opacity fade on the stage, to `to` over `duration` after `delay` ms. Reanimated skips a
 * timing (and its delay) when the system's Reduce Motion is on, unless told not to; the stage's
 * reduced version is made of fades, which are not motion (design lock, "Reduce motion" per beat),
 * so this fade always plays, at its place in the beat.
 */
export function stageFade(
  to: number,
  {
    duration,
    delay = 0,
    easing,
  }: { duration: number; delay?: number; easing?: WithTimingConfig["easing"] },
) {
  const fade = withTiming(to, { duration, easing, reduceMotion: ReduceMotion.Never });
  return delay > 0 ? withDelay(delay, fade, ReduceMotion.Never) : fade;
}
