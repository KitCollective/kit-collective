import type { ReactNode } from "react";
import { Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { choiceRowStyle } from "./choice-row-style";
import { Icon } from "./icon";
import { Text } from "./text";

export type ChoiceRowProps = {
  title: string;
  helper?: string | null;
  /** E.g. a crest. */
  leading?: ReactNode;
  /** Marks the current choice with a check. */
  selected?: boolean;
  /** Prints the title in the condensed face, for a season. */
  print?: boolean;
  /** Without a check, a chevron says the row opens something. */
  opens?: boolean;
  onPress: () => void;
  testID?: string;
};

/** One thing to pick in a flat list: hairline below, a check on the chosen one. */
export function ChoiceRow({
  title,
  helper,
  leading,
  selected = false,
  print = false,
  opens = false,
  onPress,
  testID,
}: ChoiceRowProps) {
  const theme = useKitTheme();
  const style = choiceRowStyle(theme);

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[title, helper].filter(Boolean).join(", ")}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={style.row}
    >
      {leading}
      <View style={style.main}>
        <Text variant={print ? "seasonSm" : "label"}>{title}</Text>
        {helper ? (
          <Text variant="caption" color="contentSecondary">
            {helper}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="checkmark" /> : null}
      {opens && !selected ? (
        <Icon name="chevron-forward" size="sm" color="contentSecondary" />
      ) : null}
    </NativePressable>
  );
}
