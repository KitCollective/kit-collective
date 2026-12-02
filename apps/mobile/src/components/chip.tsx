import { Pressable } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Single-select groups use radio; multi-select uses button (design-system Chip). */
  accessibilityRole?: "button" | "radio";
  testID?: string;
};

export function Chip({
  label,
  selected = false,
  onPress,
  accessibilityRole = "button",
  testID,
}: ChipProps) {
  const theme = useKitTheme();

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityState={{ selected }}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: theme.size.hitTarget,
          borderRadius: theme.radius.pill,
          borderWidth: 1,
          paddingHorizontal: theme.space.lg,
          alignItems: "center",
          justifyContent: "center",
          borderColor: selected ? theme.color.fillPrimary : theme.color.borderSubtle,
          backgroundColor: selected ? theme.color.fillPrimary : theme.color.surface,
        },
        pressed && { opacity: 0.9 },
      ]}
    >
      <Text variant="label" color={selected ? "contentInverse" : "contentPrimary"}>
        {label}
      </Text>
    </Pressable>
  );
}
