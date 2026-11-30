import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon, Pressable, Text } from "@/ui";
import { ownBidRowCopy } from "./bid-rules";
import { ownBidRowStyle } from "./foreign-jersey-style";

/**
 * Replaces Send bud while this Collector's Bud waits (docs/design-system.md → Foreign UserJersey
 * detail → Button dock). Opens the thread for that Bud.
 */
export function OwnBidRow({ amountDkk, onPress }: { amountDkk: number; onPress: () => void }) {
  const style = ownBidRowStyle(useKitTheme());
  const copy = ownBidRowCopy(amountDkk);

  return (
    <Pressable testID="own-bid-row" accessibilityLabel={copy.accessibilityLabel} onPress={onPress}>
      <View style={style.row}>
        <Text variant="label">{copy.title}</Text>
        <Text variant="seasonSm">{copy.amount}</Text>
        <View style={style.status}>
          <Text variant="caption" color="contentSecondary" align="right">
            {copy.status}
          </Text>
        </View>
        <Icon name="chevron-forward" size="sm" color="contentSecondary" />
      </View>
    </Pressable>
  );
}
