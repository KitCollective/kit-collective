import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { localeTag } from "@/locales";
import NeutralWishJersey from "./neutral-wish-jersey.svg";
import { Pressable } from "./pressable";
import { Text } from "./text";
import { wishTileStyle } from "./wish-tile-style";

export type WishTileProps = {
  title: string;
  caption: string;
  onPress: () => void;
  testID?: string;
};

/** A grid cell the size of a Jersey tile that asks for the jersey nobody has hung here yet. */
export function WishTile({ title, caption, onPress, testID }: WishTileProps) {
  const style = wishTileStyle(useKitTheme());

  return (
    <Pressable
      grow
      testID={testID}
      onPress={onPress}
      accessibilityLabel={[title, caption].join(", ")}
    >
      <View style={style.container}>
        <View style={style.frame}>
          <NeutralWishJersey width="100%" height="100%" color={style.stroke} />
        </View>
        <Text variant="seasonMd">{title.toLocaleUpperCase(localeTag())}</Text>
        <Text variant="caption" color="contentSecondary">
          {caption}
        </Text>
      </View>
    </Pressable>
  );
}
