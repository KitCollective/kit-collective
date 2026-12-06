import { type ImageSourcePropType, useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Crest } from "./crest";
import { Icon } from "./icon";
import { JerseyPhoto } from "./jersey-photo";
import {
  type JerseyTilePillTone,
  jerseyTileBadge,
  jerseyTileLabel,
  jerseyTileStyle,
} from "./jersey-tile-style";
import { isLargeText } from "./large-text";
import { Pressable } from "./pressable";
import { StatusPill } from "./status-pill";
import { Text } from "./text";

export type JerseyTileProps = {
  photo?: ImageSourcePropType;
  club: string;
  crestUri?: string | null;
  crestHeaders?: Record<string, string>;
  season: string;
  /** One second line, usually the player. */
  detail?: string;
  /** Only something that waits for the Collector. */
  pill?: string;
  /** "Ny" is `primary`; every other pill is `attention`. */
  pillTone?: JerseyTilePillTone;
  /** A private jersey shows a lock, so the Collector knows others cannot see it. */
  isPrivate?: boolean;
  onPress: () => void;
  testID?: string;
};

export function JerseyTile({
  photo,
  club,
  crestUri,
  crestHeaders,
  season,
  detail,
  pill,
  pillTone,
  isPrivate,
  onPress,
  testID,
}: JerseyTileProps) {
  const theme = useKitTheme();
  const { fontScale } = useWindowDimensions();
  const style = jerseyTileStyle(theme, { largeText: isLargeText(fontScale) });
  const badge = jerseyTileBadge({ isPrivate, pill, pillTone });

  return (
    <Pressable
      grow
      testID={testID}
      onPress={onPress}
      accessibilityLabel={jerseyTileLabel({ club, season, detail, isPrivate, pill })}
    >
      <View style={style.container}>
        <JerseyPhoto source={photo}>
          {badge?.kind === "pill" ? (
            <View style={style.pill}>
              {badge.tone === "primary" ? (
                <View style={style.primaryPill} testID="jersey-tile-pill">
                  <Text variant="caption" color="contentInverse">
                    {badge.label}
                  </Text>
                </View>
              ) : (
                <StatusPill label={badge.label} testID="jersey-tile-pill" />
              )}
            </View>
          ) : null}
          {badge?.kind === "lock" ? (
            <View style={style.lock} testID="jersey-tile-lock">
              <Icon name="lock-closed" size="sm" color="contentInverse" />
            </View>
          ) : null}
        </JerseyPhoto>
        <View style={style.caption}>
          <View style={style.leadRow}>
            <Crest uri={crestUri} headers={crestHeaders} name={club} plate />
            <View style={style.club}>
              <Text variant="headingSm" numberOfLines={style.clubLines}>
                {club}
              </Text>
            </View>
            <Text variant="seasonSm" numberOfLines={style.clubLines}>
              {season}
            </Text>
          </View>
          {detail ? (
            <Text variant="caption" color="contentSecondary" numberOfLines={style.clubLines}>
              {detail}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
