import { useRef } from "react";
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
  /** `season` says the season is on its way (Finder sæson), not the season itself. */
  seasonPending?: boolean;
  /** The club or national team; no crest is drawn without one. */
  crestName?: string | null;
  /** Vision is reading the jersey: a dashed crest slot and a grey title. */
  reading?: boolean;
  /** Front first; at most two are drawn. */
  photoUris: string[];
  testID?: string;
};

/**
 * One jersey being sorted: its photos as a small pile, then what is known about it. The side and
 * the season fade in where they land on a row that is already there (board Bulk 2 v2).
 */
export function PileRow({
  title,
  meta,
  season,
  seasonPending = false,
  crestName,
  reading = false,
  photoUris,
  testID,
}: PileRowProps) {
  const theme = useKitTheme();
  const style = pileRowStyle(theme);
  const { photo, crest, row, land } = style.motion;
  const [front, back] = photoUris;
  // A side or season known when the row appeared came with the pile; a later one lands.
  const bornWith = useRef({ crestName, season: seasonPending ? null : season });
  const crestLands = !bornWith.current.crestName;
  const landing = (later: boolean) =>
    later && land ? { animationName: { from: land.from }, animationDuration: land.duration } : null;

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
            style={
              crestLands
                ? landing(true)
                : {
                    animationName: { from: crest.from },
                    animationDuration: crest.duration,
                    animationDelay: crest.delay,
                    animationFillMode: "backwards",
                  }
            }
          >
            <Crest name={crestName} size="md" />
          </Animated.View>
        ) : reading ? (
          <View style={style.crestSlot} testID={testID ? `${testID}-reading` : undefined} />
        ) : null}
      </View>
      <Animated.View
        style={{
          ...style.text,
          ...(row
            ? {
                animationName: { from: row.from },
                animationDuration: row.duration,
                animationFillMode: "backwards",
              }
            : null),
        }}
      >
        <Animated.View key={reading ? "reading" : title} style={landing(!reading && crestLands)}>
          <Text
            variant="heading"
            color={reading ? "contentSecondary" : "contentPrimary"}
            numberOfLines={2}
          >
            {title}
          </Text>
        </Animated.View>
        <Text variant="caption" color="contentSecondary" numberOfLines={1}>
          {meta}
        </Text>
      </Animated.View>
      {season ? (
        <Animated.View
          key={seasonPending ? "pending" : season}
          style={landing(!seasonPending && bornWith.current.season !== season)}
        >
          {seasonPending ? (
            <Text variant="caption" color="contentSecondary">
              {season}
            </Text>
          ) : (
            <Text variant="seasonSm">{season}</Text>
          )}
        </Animated.View>
      ) : null}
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
