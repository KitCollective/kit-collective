import { StyleSheet, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Avatar, Icon, Pressable, Text } from "@/ui";
import { foreignOwnerRowStyle } from "./foreign-jersey-style";
import type { ForeignOwnerRowView } from "./foreign-jersey-view-model";

/**
 * The owner, last on a foreign UserJersey: Avatar, Handle, city and jersey count. Opens Peer
 * Profil. The peer jersey response carries no owner photo, so the Avatar shows the initial.
 */
export function ForeignJerseyOwnerRow({
  owner,
  onPress,
}: {
  owner: ForeignOwnerRowView;
  onPress: () => void;
}) {
  const style = foreignOwnerRowStyle(useKitTheme());

  return (
    <Pressable
      testID="foreign-jersey-owner-row"
      accessibilityLabel={owner.accessibilityLabel}
      onPress={onPress}
    >
      <View style={[style.row, styles.hairline]}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Avatar name={owner.handle} label={owner.handle} />
        </View>
        <View style={style.text}>
          <Text variant="label" numberOfLines={1}>
            {owner.handle}
          </Text>
          <Text variant="caption" color="contentSecondary" numberOfLines={1}>
            {owner.caption}
          </Text>
        </View>
        <Icon name="chevron-forward" size="sm" color="contentSecondary" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ hairline: { borderTopWidth: StyleSheet.hairlineWidth } });
