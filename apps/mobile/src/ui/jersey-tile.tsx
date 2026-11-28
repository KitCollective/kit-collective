import { type ImageSourcePropType, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Crest } from "./crest";
import { JerseyPhoto } from "./jersey-photo";
import { jerseyTileLabel, jerseyTileStyle } from "./jersey-tile-style";
import { Pressable } from "./pressable";
import { StatusPill } from "./status-pill";
import { Text } from "./text";

export type JerseyTileProps = {
  photo?: ImageSourcePropType;
  club: string;
  crestUri?: string | null;
  season: string;
  /** One second line, usually the player. */
  detail?: string;
  /** Only something that waits for the Collector. */
  pill?: string;
  onPress: () => void;
  testID?: string;
};

export function JerseyTile({
  photo,
  club,
  crestUri,
  season,
  detail,
  pill,
  onPress,
  testID,
}: JerseyTileProps) {
  const theme = useKitTheme();
  const style = jerseyTileStyle(theme);

  return (
    <Pressable
      grow
      testID={testID}
      onPress={onPress}
      accessibilityLabel={jerseyTileLabel({ club, season, detail, pill })}
    >
      <View style={style.container}>
        <JerseyPhoto source={photo}>
          {pill ? (
            <View style={style.pill}>
              <StatusPill label={pill} testID="jersey-tile-pill" />
            </View>
          ) : null}
        </JerseyPhoto>
        <View style={style.caption}>
          <View style={style.leadRow}>
            <Crest uri={crestUri} name={club} plate />
            <View style={style.club}>
              <Text variant="headingSm" numberOfLines={1}>
                {club}
              </Text>
            </View>
            <Text variant="seasonSm" numberOfLines={1}>
              {season}
            </Text>
          </View>
          {detail ? (
            <Text variant="caption" color="contentSecondary" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
