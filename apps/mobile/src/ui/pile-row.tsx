import { Image, View } from "react-native";
import Animated from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { Crest } from "./crest";
import { pileRowStyle } from "./pile-row-style";
import { Skeleton } from "./skeleton";
import { Text } from "./text";

export type PileRowProps = {
  title: string;
  meta: string;
  season?: string | null;
  /** The club or national team; no crest is drawn without one. */
  crestName?: string | null;
  /** Front first; at most two are drawn. */
  photoUris: string[];
  testID?: string;
};

/** One jersey being sorted: its photos as a small pile, then what is known about it. */
export function PileRow({ title, meta, season, crestName, photoUris, testID }: PileRowProps) {
  const theme = useKitTheme();
  const style = pileRowStyle(theme);
  const { photo, crest } = style.motion;
  const [front, back] = photoUris;

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={[title, season, meta].filter(Boolean).join(", ")}
      style={style.row}
    >
      <Animated.View
        style={{
          ...style.stack,
          animationName: { from: photo.from },
          animationDuration: photo.duration,
          animationFillMode: "backwards",
        }}
      >
        {back ? (
          <View style={style.back}>
            <Image source={{ uri: back }} style={style.image} accessibilityIgnoresInvertColors />
          </View>
        ) : null}
        {front ? (
          <View style={style.front}>
            <Image source={{ uri: front }} style={style.image} accessibilityIgnoresInvertColors />
          </View>
        ) : null}
      </Animated.View>
      <View style={style.crest}>
        {crestName ? (
          <Animated.View
            style={{
              animationName: { from: crest.from },
              animationDuration: crest.duration,
              animationDelay: crest.delay,
              animationFillMode: "backwards",
            }}
          >
            <Crest name={crestName} size="md" />
          </Animated.View>
        ) : null}
      </View>
      <View style={style.text}>
        <Text variant="heading" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" color="contentSecondary" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      {season ? <Text variant="seasonSm">{season}</Text> : null}
    </View>
  );
}

/** The pile that is still being read. */
export function PileRowWaiting({ photoUri }: { photoUri: string }) {
  const theme = useKitTheme();
  const style = pileRowStyle(theme);

  return (
    <View style={style.row} accessibilityElementsHidden importantForAccessibility="no">
      <View style={style.stack}>
        <View style={style.waiting}>
          <Image source={{ uri: photoUri }} style={style.image} accessibilityIgnoresInvertColors />
        </View>
      </View>
      <View style={style.crest} />
      <View style={style.waitingText}>
        <Skeleton shape="line" />
        <Skeleton shape="line" />
      </View>
    </View>
  );
}
