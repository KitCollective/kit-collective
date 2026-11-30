import { Image, StyleSheet, View } from "react-native";
import { resolvePeerAvatarUrl } from "@/api/peer-profile";
import { useKitTheme } from "@/kit-theme";
import { Avatar, Icon, Pressable, Text } from "@/ui";
import { searchRowStyle } from "./search-row-style";
import { searchTilePhotoSource } from "./search-tile-photo";
import type { SearchHitLeading } from "./search-view-model";

type TypeaheadHitRowProps = {
  name: string;
  caption: string;
  accessibilityLabel: string;
  leading: SearchHitLeading;
  accessToken: string | null | undefined;
  onPress: () => void;
  testID: string;
};

function LeadingSlot({
  leading,
  accessToken,
}: {
  leading: SearchHitLeading;
  accessToken: string | null | undefined;
}) {
  const style = searchRowStyle(useKitTheme());

  switch (leading.kind) {
    case "number":
      return (
        <View style={style.box}>
          <Text variant="seasonSm">{leading.number}</Text>
        </View>
      );
    case "thumb":
      return (
        <View style={style.box}>
          <Image
            accessibilityIgnoresInvertColors
            source={searchTilePhotoSource(leading.photo, accessToken)}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
          />
        </View>
      );
    case "avatar": {
      const uri = resolvePeerAvatarUrl(leading.avatarUrl);
      return (
        <Avatar
          name={leading.handle}
          label={leading.handle}
          uri={uri}
          headers={accessToken && uri ? { Authorization: `Bearer ${accessToken}` } : undefined}
          size="sm"
        />
      );
    }
    case "initials":
      return (
        <View style={style.box}>
          <Text variant="label">{leading.label}</Text>
        </View>
      );
    default: {
      const _exhaustive: never = leading;
      return _exhaustive;
    }
  }
}

/**
 * One row of the typeahead list and of Samlere (docs/design-system.md → Søg home and typeahead).
 * Not List row: that has no leading slot.
 */
export function TypeaheadHitRow({
  name,
  caption,
  accessibilityLabel,
  leading,
  accessToken,
  onPress,
  testID,
}: TypeaheadHitRowProps) {
  const style = searchRowStyle(useKitTheme());

  return (
    <Pressable testID={testID} accessibilityLabel={accessibilityLabel} onPress={onPress}>
      <View style={[style.row, styles.hairline]}>
        <View
          style={style.leading}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <LeadingSlot leading={leading} accessToken={accessToken} />
        </View>
        <View style={style.text}>
          <Text variant="label" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" color="contentSecondary" numberOfLines={1}>
            {caption}
          </Text>
        </View>
        <Icon name="chevron-forward" size="sm" color="contentSecondary" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ hairline: { borderBottomWidth: StyleSheet.hairlineWidth } });
