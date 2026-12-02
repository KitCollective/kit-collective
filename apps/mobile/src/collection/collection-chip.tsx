import { Pressable, StyleSheet } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";

type CollectionChipProps = {
  label: string;
  /** Optional count after the label. */
  count?: number;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
};

/**
 * Samling chip, Revision 2026-10-10: unselected is `fill.secondary` with no border, selected
 * is `fill.primary`. The shared `Chip` (surface + border, one string label) is Confirm's
 * chip and stays as it is, so the Samling row and the Vis og sortér sheet draw this pill.
 */
export function CollectionChip({
  label,
  count,
  selected = false,
  onPress,
  testID,
}: CollectionChipProps) {
  const theme = useKitTheme();
  const textColor = selected ? "contentInverse" : "contentPrimary";

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          minHeight: theme.size.hitTarget,
          borderRadius: theme.radius.pill,
          paddingHorizontal: theme.space.lg,
          gap: theme.space.sm,
          backgroundColor: selected ? theme.color.fillPrimary : theme.color.fillSecondary,
        },
        pressed && { opacity: 0.9 },
      ]}
    >
      <Text variant="label" color={textColor}>
        {label}
      </Text>
      {count === undefined ? null : (
        <Text variant="caption" color={textColor}>
          {count}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
});
