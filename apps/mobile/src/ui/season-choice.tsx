import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Pressable } from "./pressable";
import { seasonChoiceStyle } from "./season-choice-style";
import { Text } from "./text";

export type SeasonChoiceProps = {
  options: ReadonlyArray<{ id: string; short: string; label: string; suggested: boolean }>;
  onChoose: (id: string) => void;
  /** What is being chosen, for screen readers. */
  label: string;
};

/** Three seasons as big buttons: one tap answers. */
export function SeasonChoice({ options, onChoose, label }: SeasonChoiceProps) {
  const theme = useKitTheme();
  const row = seasonChoiceStyle(theme, { suggested: false }).row;

  return (
    <View style={row} accessibilityLabel={label}>
      {options.map((option, index) => {
        const style = seasonChoiceStyle(theme, { suggested: option.suggested });
        return (
          <View key={option.id} style={style.item}>
            <Pressable
              testID={`season-choice-${index}`}
              haptic="commit"
              onPress={() => onChoose(option.id)}
              accessibilityLabel={option.label}
            >
              <View style={style.cell}>
                <Text variant="season" numberOfLines={1}>
                  {option.short}
                </Text>
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
