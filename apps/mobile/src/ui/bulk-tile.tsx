import { Image, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { bulkTileStyle } from "./bulk-tile-style";
import { Crest } from "./crest";
import { jerseyPhotoImageStyle } from "./jersey-photo-style";
import { Pressable } from "./pressable";
import { Skeleton } from "./skeleton";
import { StatusPill } from "./status-pill";
import { Text } from "./text";

export type BulkTileProps = {
  photoUri: string;
  caption: string;
  crestName?: string | null;
  /** The side's mark; the crest shows the side's first letter without one. */
  crestUri?: string | null;
  crestHeaders?: Record<string, string>;
  /** Only on a jersey that waits for an answer. */
  pill?: string | null;
  /** Still being read: a bar stands where the caption will be. */
  reading?: boolean;
  /** The whole tile in words, for screen readers. */
  label: string;
  onPress: () => void;
  testID?: string;
};

/** One jersey of a bulk add: its front, crest and season. */
export function BulkTile({
  photoUri,
  caption,
  crestName,
  crestUri,
  crestHeaders,
  pill,
  reading = false,
  label,
  onPress,
  testID,
}: BulkTileProps) {
  const theme = useKitTheme();
  const style = bulkTileStyle(theme, { asking: Boolean(pill) });

  return (
    <Pressable testID={testID} onPress={onPress} accessibilityLabel={label}>
      <View style={style.container}>
        <View style={style.frame}>
          <Image
            source={{ uri: photoUri }}
            style={jerseyPhotoImageStyle}
            accessibilityIgnoresInvertColors
          />
          {pill ? (
            <View style={style.pill}>
              <StatusPill label={pill} />
            </View>
          ) : null}
        </View>
        <View style={style.caption}>
          {reading ? (
            <View style={style.text}>
              <Skeleton shape="line" />
            </View>
          ) : (
            <>
              {crestName ? <Crest uri={crestUri} headers={crestHeaders} name={crestName} /> : null}
              <View style={style.text}>
                <Text variant="seasonSm" numberOfLines={1}>
                  {caption}
                </Text>
              </View>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}
