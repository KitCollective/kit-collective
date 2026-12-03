import { Image } from "expo-image";
import { useEffect, useMemo } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { sortingStageStyle } from "./sorting-stage-style";

export type SortingDeckProps = {
  /** The photos not on a row yet, top first; at most six are passed. */
  uris: string[];
  /** Rows have started landing: the deck steps back above the list. */
  small: boolean;
  /** Vision is reading: the top photo riffles. */
  riffling: boolean;
  /** Width of the stage the deck sits in. */
  stageWidth: number;
};

/**
 * Beat 1 of "Fra bunke til trøjer": every photo in one deck, the top one riffling while Vision
 * reads. Reduce motion keeps the deck still and only moves it between its two places.
 */
export function SortingDeck({ uris, small, riffling, stageWidth }: SortingDeckProps) {
  const theme = useKitTheme();
  const style = sortingStageStyle(theme);
  const reduced = theme.motion.reduced;
  const { riffle: riffleMs, gather } = theme.motion.pileToJersey;
  const ease = useMemo(() => Easing.bezier(...theme.motion.easing.out), [theme]);
  const bigY = theme.space.xl;
  const smallY = style.listTop / 2 - style.deckHeight / 2;
  const scale = useSharedValue(small ? style.smallScale : 1);
  const y = useSharedValue(small ? smallY : bigY);
  const riffle = useSharedValue(0);

  useEffect(() => {
    const toScale = small ? style.smallScale : 1;
    const toY = small ? smallY : bigY;
    if (reduced) {
      scale.set(toScale);
      y.set(toY);
      return;
    }
    scale.set(withTiming(toScale, { duration: gather, easing: ease }));
    y.set(withTiming(toY, { duration: gather, easing: ease }));
  }, [bigY, ease, gather, reduced, scale, small, smallY, style.smallScale, y]);

  const canRiffle = riffling && !reduced && uris.length > 1;
  useEffect(() => {
    if (!canRiffle) {
      cancelAnimation(riffle);
      riffle.set(0);
      return;
    }
    riffle.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: riffleMs, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: riffleMs, easing: ease }),
          withTiming(0, { duration: riffleMs * 4 }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(riffle);
  }, [canRiffle, ease, riffle, riffleMs]);

  const deckStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: y.get() }, { scale: scale.get() }],
  }));
  const reach = style.deckWidth / 3;
  const topStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: riffle.get() * reach }, { rotate: `${riffle.get() * 14}deg` }],
  }));

  const drawn = [...uris].reverse();
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        {
          position: "absolute",
          left: stageWidth / 2 - style.deckWidth / 2,
          width: style.deckWidth,
          aspectRatio: theme.size.tileAspect,
        },
        deckStyle,
      ]}
    >
      {drawn.map((uri, index) => {
        const place = uris.length - 1 - index;
        const jitter = style.jitter(place);
        return (
          <Animated.View
            key={uri}
            style={[{ position: "absolute" }, place === 0 ? topStyle : undefined]}
          >
            <View
              style={{
                ...style.photo,
                transform: [
                  { translateX: jitter.x },
                  { translateY: jitter.y },
                  { rotate: `${jitter.rotate}deg` },
                ],
              }}
            >
              <Image
                source={{ uri }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={0}
                style={style.image}
                accessibilityIgnoresInvertColors
              />
            </View>
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}
