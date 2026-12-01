import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { SegmentedControl } from "./segmented-control";
import { Text } from "./text";
import { visibilityControlStyle } from "./visibility-control-style";

export type VisibilityControlProps<T extends string> = {
  /** What is being chosen, for screen readers: "Synlighed". */
  label: string;
  /** The three steps, in order. Each cell is read as the name plus its step. */
  options: readonly { value: T; label: string; accessibilityLabel: string; testID?: string }[];
  value: T;
  onChange: (value: T) => void;
  /** One line for the chosen step. */
  line: string;
  testID?: string;
};

/** Jersey visibility: one choice in three steps, with one line for the chosen step. */
export function VisibilityControl<T extends string>({
  label,
  options,
  value,
  onChange,
  line,
  testID,
}: VisibilityControlProps<T>) {
  const theme = useKitTheme();
  const style = visibilityControlStyle(theme);

  return (
    <View testID={testID} style={style.container}>
      <SegmentedControl
        label={label}
        options={options}
        value={value}
        onChange={onChange}
        grow="byLabel"
        stackWhenTight
      />
      <Text variant="caption" color="contentSecondary">
        {line}
      </Text>
    </View>
  );
}
