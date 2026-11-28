import { type ReactNode, useState } from "react";
import {
  Pressable as NativePressable,
  type PressableProps as NativeProps,
  StyleSheet,
} from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { type HapticToken, performHaptic, useKitTheme } from "@/kit-theme";
import { pressStyle } from "./pressable-style";

export type PressableProps = Pick<
  NativeProps,
  "onPress" | "disabled" | "testID" | "accessibilityLabel" | "accessibilityState"
> & {
  /** Played on press, for a moment the theme names. Leave out for everyday taps. */
  haptic?: HapticToken;
  /** Lets the pressable share a row or column with siblings. */
  grow?: boolean;
  children: ReactNode;
};

export function Pressable({ haptic, grow, onPress, children, ...native }: PressableProps) {
  const theme = useKitTheme();
  const [pressed, setPressed] = useState(false);

  return (
    <NativePressable
      {...native}
      accessibilityRole="button"
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={(event) => {
        if (haptic) performHaptic(theme, haptic);
        onPress?.(event);
      }}
      style={grow ? styles.grow : undefined}
    >
      <Animated.View
        style={{
          ...pressStyle(theme, { pressed }),
          transitionProperty: "transform",
          transitionDuration: theme.motion.duration.press,
          transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
        }}
      >
        {children}
      </Animated.View>
    </NativePressable>
  );
}

const styles = StyleSheet.create({ grow: { flex: 1 } });
