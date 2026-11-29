import { Pressable as NativePressable } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { switchStyle } from "./switch-style";

export type SwitchProps = {
  value: boolean;
  onChange: (value: boolean) => void;
  /** What the switch turns on, for screen readers. */
  label: string;
  disabled?: boolean;
  testID?: string;
};

export function Switch({ value, onChange, label, disabled = false, testID }: SwitchProps) {
  const theme = useKitTheme();
  const style = switchStyle(theme, { on: value, disabled });

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        performHaptic(theme, "step");
        onChange(!value);
      }}
      style={style.hit}
    >
      <Animated.View style={style.track}>
        <Animated.View
          style={{
            ...style.thumb,
            transform: [{ translateX: style.thumbOffset }],
            transitionProperty: "transform",
            transitionDuration: style.duration,
            transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
          }}
        />
      </Animated.View>
    </NativePressable>
  );
}
