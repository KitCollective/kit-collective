import { useState } from "react";
import { Pressable as NativePressable, View } from "react-native";
import { performHaptic, useKitTheme } from "@/kit-theme";
import {
  type SegmentGrow,
  type SegmentKind,
  segmentCellGrow,
  segmentedControlStyle,
  segmentsFitOneRow,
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
  /**
   * Put the cells under each other, full width, when their labels do not fit side by side (large
   * text). Every cell stays on screen and no label is cut, shrunk or broken inside a word.
   */
  stackWhenTight?: boolean;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  kind = "text",
  grow = false,
  stackWhenTight = false,
}: SegmentedControlProps<T>) {
  const theme = useKitTheme();
  const [trackWidth, setTrackWidth] = useState<number | null>(null);
  const [labelWidths, setLabelWidths] = useState<Partial<Record<string, number>>>({});
  const rowStyle = segmentedControlStyle(theme, { kind });
  const stacked =
    stackWhenTight &&
    !segmentsFitOneRow({
      trackWidth,
      labelWidths: options.map((option) => labelWidths[option.value] ?? null),
      ...rowStyle.fit,
    });
  const style = stacked ? segmentedControlStyle(theme, { kind, stacked }) : rowStyle;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={style.track}
      onLayout={
        stackWhenTight ? (event) => setTrackWidth(event.nativeEvent.layout.width) : undefined
      }
    >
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
            style={[style.cell, stacked ? null : segmentCellGrow(grow), selected && style.selected]}
          >
            <View
              onLayout={
                stackWhenTight
                  ? (event) => {
                      const { width } = event.nativeEvent.layout;
                      setLabelWidths((current) =>
                        current[option.value] === width
                          ? current
                          : { ...current, [option.value]: width },
                      );
                    }
                  : undefined
              }
            >
              <Text
                variant={style.labelVariant}
                color={selected ? "contentPrimary" : "contentSecondary"}
                align={stacked ? "center" : undefined}
              >
                {option.label}
              </Text>
            </View>
          </NativePressable>
        );
      })}
    </View>
  );
}
