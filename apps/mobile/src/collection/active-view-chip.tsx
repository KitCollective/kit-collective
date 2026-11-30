import { View } from "react-native";
import { activeViewChipStyle } from "@/collection/active-view-chip-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, Pressable, Text } from "@/ui";

type ActiveViewChipProps = {
  label: string;
  onClear: () => void;
};

export function ActiveViewChip({ label, onClear }: ActiveViewChipProps) {
  const style = activeViewChipStyle(useKitTheme());

  return (
    <View style={style.row}>
      <Pressable
        testID="collection-view-clear"
        accessibilityLabel={copy.collection.clearView(label)}
        onPress={onClear}
      >
        <View style={style.target}>
          <View style={style.chip}>
            <Text variant="headingSm">{label}</Text>
            <Icon name="close" size="sm" />
          </View>
        </View>
      </Pressable>
    </View>
  );
}
