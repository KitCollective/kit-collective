import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { factLineStyle } from "./fact-line-style";
import { Skeleton } from "./skeleton";
import { Text } from "./text";
import type { TextVariant } from "./text-style";

export type FactLineProps = {
  label: string;
  /** Undefined while the value is not known yet. */
  value?: string;
  variant?: Extract<TextVariant, "title" | "season" | "label">;
  last?: boolean;
  testID?: string;
};

/** A named value in a row: label to the left, value large enough to read at a glance. */
export function FactLine({ label, value, variant = "label", last = false, testID }: FactLineProps) {
  const theme = useKitTheme();
  const style = factLineStyle(theme, { last });

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={style.row}
    >
      <View style={style.label}>
        <Text variant="caption" color="contentSecondary">
          {label}
        </Text>
      </View>
      <View style={style.value}>
        {value ? (
          <Animated.View entering={FadeIn.duration(style.revealDuration)}>
            <Text variant={variant} numberOfLines={1}>
              {value}
            </Text>
          </Animated.View>
        ) : (
          <View style={style.skeleton}>
            <Skeleton shape="line" />
          </View>
        )}
      </View>
    </View>
  );
}
