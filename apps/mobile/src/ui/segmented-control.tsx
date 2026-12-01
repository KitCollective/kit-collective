import { Pressable as NativePressable, View } from "react-native";
import { performHaptic, useKitTheme } from "@/kit-theme";
import {
  type SegmentGrow,
  type SegmentKind,
  segmentCellGrow,
  segmentedControlStyle,
} from "./segmented-control-style";
import { Text } from "./text";

export type SegmentedControlProps<T extends string> = {
  options: readonly {
    value: T;
    label: string;
    /** What a screen reader says for the cell, when the visible word alone is not enough. */
    accessibilityLabel?: string;
    testID?: string;
  }[];
  value: T;
  onChange: (value: T) => void;
  /** What is being chosen, for screen readers. */
  label: string;
  kind?: SegmentKind;
  /** Share the whole row, equally or by label length; otherwise as wide as the words. */
  grow?: SegmentGrow;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  kind = "text",
  grow = false,
}: SegmentedControlProps<T>) {
  const theme = useKitTheme();
  const style = segmentedControlStyle(theme, { kind });

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={style.track}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <NativePressable
            key={option.value}
            testID={option.testID}
            accessibilityRole="radio"
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) performHaptic(theme, "step");
              onChange(option.value);
            }}
            style={[style.cell, segmentCellGrow(grow), selected && style.selected]}
          >
            <Text
              variant={style.labelVariant}
              color={selected ? "contentPrimary" : "contentSecondary"}
            >
              {option.label}
            </Text>
          </NativePressable>
        );
      })}
    </View>
  );
}
