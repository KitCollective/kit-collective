import { useEffect, useMemo, useRef } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { BRAND_MOMENTS } from "@/first-session/brand-moments";
import { type Theme, useKitTheme } from "@/kit-theme";

type ConfirmScanLineProps = {
  /** True while the first identity read of this photo is running. */
  active: boolean;
  /** Height of the photo the line travels over. */
  height: number;
};

/**
 * Vision at work on the front photo (docs/design-system.md, Brand moments): a scan line passes
 * over the photo while the first read runs, and the crest ring pulses once when it ends. The
 * parent decides *whether* via the scan-line ledger (once per photo); under Reduce Motion this
 * renders nothing, so the end state is the same.
 */
export function ConfirmScanLine({ active, height }: ConfirmScanLineProps) {
  const theme = useKitTheme();
  const reduceMotion = theme.motion.reduced;
  const styles = useMemo(() => scanStyles(theme), [theme]);
  const ease = useMemo(() => Easing.bezier(...theme.motion.easing.out), [theme]);
  const scanLineHeight = theme.space.xxs;
  const quick = theme.motion.duration.quick;
  const base = theme.motion.duration.base;
  const scanY = useSharedValue(0);
  const scanOpacity = useSharedValue(0);
  const ringOpacity = useSharedValue(0);
  const wasActive = useRef(false);

  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    if (active) {
      wasActive.current = true;
      scanOpacity.set(withTiming(1, { duration: quick }));
      scanY.set(0);
      scanY.set(
        withRepeat(
          withTiming(height - scanLineHeight, {
            duration: BRAND_MOMENTS.visionAtWork.scanPassMs,
            easing: ease,
          }),
          -1,
          false,
        ),
      );
      return;
    }
    cancelAnimation(scanY);
    scanOpacity.set(withTiming(0, { duration: quick }));
    if (wasActive.current) {
      wasActive.current = false;
      ringOpacity.set(
        withSequence(
          withTiming(1, { duration: quick, easing: ease }),
          withTiming(0, { duration: base, easing: ease }),
        ),
      );
    }
  }, [
    active,
    base,
    ease,
    height,
    quick,
    reduceMotion,
    ringOpacity,
    scanLineHeight,
    scanOpacity,
    scanY,
  ]);

  const scanStyle = useAnimatedStyle(() => ({
    opacity: scanOpacity.get(),
    transform: [{ translateY: scanY.get() }],
  }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: ringOpacity.get() }));

  if (reduceMotion) {
    return null;
  }

  return (
    <>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        style={[styles.scanLine, { backgroundColor: theme.color.contentInverse }, scanStyle]}
      />
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        style={[styles.ring, { borderColor: theme.color.contentInverse }, ringStyle]}
      />
    </>
  );
}

function scanStyles(theme: Theme) {
  return StyleSheet.create({
    scanLine: {
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      height: theme.space.xxs,
    },
    ring: {
      ...StyleSheet.absoluteFill,
      borderWidth: theme.space.xxs,
      borderRadius: theme.radius.md,
    },
  });
}
