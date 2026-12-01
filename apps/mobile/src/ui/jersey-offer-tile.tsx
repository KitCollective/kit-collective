import { type ImageSourcePropType, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { jerseyOfferTileLabel, jerseyOfferTileStyle } from "./jersey-offer-tile-style";
import { JerseyPhoto } from "./jersey-photo";
import { Pressable } from "./pressable";
import { StatusPill } from "./status-pill";
import { Text } from "./text";

export type JerseyOfferTileProps = {
  photo?: ImageSourcePropType;
  season: string;
  /** "str. M". */
  size: string;
  /** Type and player. */
  detail: string;
  /** Handle and city. */
  owner: string;
  /** The words of the mark, only on a jersey that is open for bids. */
  mark?: string;
  onPress: () => void;
  testID?: string;
};

/**
 * `JerseyTile` `offer`: another Collector's jersey on a page that already names the side, so
 * there is no crest or club line.
 */
export function JerseyOfferTile({
  photo,
  season,
  size,
  detail,
  owner,
  mark,
  onPress,
  testID,
}: JerseyOfferTileProps) {
  const style = jerseyOfferTileStyle(useKitTheme());

  return (
    <Pressable
      grow
      testID={testID}
      onPress={onPress}
      accessibilityLabel={jerseyOfferTileLabel({ season, size, detail, owner, mark })}
    >
      <View style={style.container}>
        <JerseyPhoto source={photo}>
          {mark ? (
            <View style={style.mark}>
              <StatusPill label={mark} testID="jersey-offer-mark" />
            </View>
          ) : null}
        </JerseyPhoto>
        <View style={style.seasonRow}>
          <Text variant="seasonMd" numberOfLines={1}>
            {season}
          </Text>
          <Text variant="headingSm">{size}</Text>
        </View>
        <Text variant="caption" color="contentSecondary" numberOfLines={2}>
          {detail}
        </Text>
        <Text variant="caption" color="contentSecondary" numberOfLines={2}>
          {owner}
        </Text>
      </View>
    </Pressable>
  );
}
