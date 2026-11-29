import { View } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { progressBarStyle, progressValue } from "./progress-bar-style";

export type ProgressBarProps = {
  done: number;
  total: number;
  /** What is in progress, for screen readers. */
  label: string;
};

export function ProgressBar({ done, total, label }: ProgressBarProps) {
  const theme = useKitTheme();
  const style = progressBarStyle(theme);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: total, now: Math.min(done, total) }}
      style={style.track}
    >
      <Animated.View
        style={{
          ...style.fill,
          width: `${progressValue(done, total) * 100}%`,
          transitionProperty: "width",
          transitionDuration: style.duration,
          transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
        }}
      />
    </View>
  );
}
