import { Pressable as NativePressable, View } from "react-native";
import type { WishChipOption } from "@/components/wishlist-sheet-logic";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import { wishChoiceStyle } from "./wish-choice-style";

type WishChoicesProps<T extends string> = {
  label: string;
  options: WishChipOption<T>[];
  onSelect: (value: T | null) => void;
  grow?: boolean;
};

export function WishChoices<T extends string>({
  label,
  options,
  onSelect,
  grow = false,
}: WishChoicesProps<T>) {
  const theme = useKitTheme();
  const { row } = wishChoiceStyle(theme, { selected: false, grow });

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={row}>
      {options.map((option) => {
        const style = wishChoiceStyle(theme, { selected: option.selected, grow });
        return (
          <NativePressable
            key={option.value ?? "all"}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: option.selected }}
            style={style.slot}
            onPress={() => {
              if (!option.selected) performHaptic(theme, "step");
              onSelect(option.value);
            }}
          >
            <View style={style.cell}>
              <Text variant="headingSm">{option.label}</Text>
            </View>
          </NativePressable>
        );
      })}
    </View>
  );
}
