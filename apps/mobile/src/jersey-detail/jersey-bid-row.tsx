import { Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import { pressStyle } from "@/ui/pressable-style";
import { jerseyBidRowStyle } from "./jersey-bid-row-style";
import type { BidRowView } from "./jersey-detail-view-model";

/** Bids waiting for the Collector, as one line. No amount. */
export function JerseyBidRow({ row, onPress }: { row: BidRowView; onPress: () => void }) {
  const theme = useKitTheme();
  const style = jerseyBidRowStyle(theme);

  return (
    <NativePressable
      testID="jersey-detail-bid-row"
      accessibilityRole="button"
      accessibilityLabel={row.accessibilityLabel}
      accessibilityHint={row.accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [style.row, pressStyle(theme, { pressed })]}
    >
      <View style={style.text}>
        <Text variant="body">{row.text}</Text>
      </View>
      <View style={style.action}>
        <Text variant="label">{row.actionLabel}</Text>
      </View>
    </NativePressable>
  );
}
