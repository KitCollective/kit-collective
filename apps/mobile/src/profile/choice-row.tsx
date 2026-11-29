import { Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon, Text } from "@/ui";
import { profileStyle } from "./profile-style";

/** One line of a single-choice list: the chosen one is heavier and has a check. */
export function ChoiceRow({
  title,
  selected,
  onPress,
  testID,
  inset = true,
}: {
  title: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
  /** False inside a sheet, which has its own side padding. */
  inset?: boolean;
}) {
  const style = profileStyle(useKitTheme());

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[style.choice, !inset && style.flush]}
    >
      <View style={style.choiceLabel}>
        <Text variant={selected ? "label" : "body"}>{title}</Text>
      </View>
      {selected ? <Icon name="checkmark" /> : null}
    </NativePressable>
  );
}
