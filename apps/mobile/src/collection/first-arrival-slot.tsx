import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon, Pressable, Text } from "@/ui";

type FirstArrivalSlotProps = {
  label: string;
  note: string;
  onPress: () => void;
  testID?: string;
};

/** The one open place a Collector arrives to before the first jersey is saved. */
export function FirstArrivalSlot({ label, note, onPress, testID }: FirstArrivalSlotProps) {
  const theme = useKitTheme();

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: theme.space.md,
        paddingHorizontal: theme.space.xl,
      }}
    >
      <Pressable testID={testID} onPress={onPress} accessibilityLabel={label}>
        <View
          style={{
            alignItems: "center",
            justifyContent: "center",
            aspectRatio: theme.size.tileAspect,
            gap: theme.space.sm,
            padding: theme.space.xl,
            borderWidth: 1,
            borderStyle: "dashed",
            borderRadius: theme.radius.lg,
            borderColor: theme.color.rail,
          }}
        >
          <Icon name="add" />
          <Text variant="label" align="center">
            {label}
          </Text>
        </View>
      </Pressable>
      <View testID="collection-first-note">
        <Text variant="body" color="contentSecondary" align="center">
          {note}
        </Text>
      </View>
    </View>
  );
}
