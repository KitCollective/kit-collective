import type { JerseySize } from "@kit/domain";
import { Pressable as NativePressable, View } from "react-native";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { sizeFromSegment, sizeSegmentOptions, sizeSegmentValue } from "./size-segment-options";
import { sizeSegmentStyle } from "./size-segment-style";
import { Text } from "./text";

type SizeSegmentBaseProps = {
  /** What is being chosen, for screen readers. */
  label: string;
  /** Each choice gets `${testIDPrefix}-${size}` (and `-all` for **Alle**). */
  testIDPrefix?: string;
};

export type SizeSegmentProps = SizeSegmentBaseProps &
  (
    | {
        /** No size selects no choice. */
        value: JerseySize | null;
        onChange: (size: JerseySize) => void;
        allLabel?: undefined;
      }
    | {
        /** A filter: **Alle** comes first and stands for no size. */
        allLabel: string;
        value: JerseySize | null;
        onChange: (size: JerseySize | null) => void;
      }
  );

/**
 * The one size picker: XS to XXL as choice chips, with **Alle** first on a filter. The row wraps
 * at large text, so a size is never broken inside its word.
 */
export function SizeSegment(props: SizeSegmentProps) {
  const { label, testIDPrefix, value, allLabel } = props;
  const theme = useKitTheme();
  const selectedValue = sizeSegmentValue(value, allLabel !== undefined);

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={sizeSegmentStyle(theme, { selected: false }).row}
    >
      {sizeSegmentOptions({ allLabel, testIDPrefix }).map((option) => {
        const selected = option.value === selectedValue;
        return (
          <NativePressable
            key={option.value}
            testID={option.testID}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            style={sizeSegmentStyle(theme, { selected }).cell}
            onPress={() => {
              if (!selected) performHaptic(theme, "step");
              const size = sizeFromSegment(option.value);
              if (props.allLabel !== undefined) {
                props.onChange(size);
              } else if (size !== null) {
                props.onChange(size);
              }
            }}
          >
            <Text variant="headingSm">{option.label}</Text>
          </NativePressable>
        );
      })}
    </View>
  );
}
