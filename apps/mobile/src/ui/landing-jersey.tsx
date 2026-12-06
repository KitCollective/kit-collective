// expo-image keeps each decoded photo in memory, so the photo that leaves the deck is drawn at
// once in its flight and on its row, never as an empty frame for a moment.
import { Image } from "expo-image";
import { useEffect, useMemo } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useKitTheme } from "@/kit-theme";
import { Crest } from "./crest";
import { sortingStageStyle } from "./sorting-stage-style";
import { StatusPill } from "./status-pill";
import { Text } from "./text";

/** Depth of the stack's turn into a card, in points: far enough that it turns, not warps. */
const TURN_PERSPECTIVE = 900;

export type LandingJerseyProps = {
  /** "hero" for the run's first jersey, "fast" for the rest. */
  mode: "hero" | "fast";
  title: string;
  meta: string;
  season: string | null;
  seasonPending: boolean;
  crestName: string | null;
  /** The side's mark; the crest shows the side's first letter without one. */
  crestUri?: string | null;
  crestHeaders?: Record<string, string>;
  reading: boolean;
  asks: string | null;
  /** Front first; two are drawn. */
  photoUris: string[];
  stageWidth: number;
  /** Called on the JS thread once the jersey has reached the list. */
  onLanded: () => void;
};

/**
 * Beats 2 to 4 of "Fra bunke til trøjer". The jersey's photos leave the deck and stack; for the
 * first jersey the stack turns into a card where crest, side and season fade in as Vision
 * delivers them, and the card lands on the list. Later jerseys fly straight to the list.
 * Never rendered under reduce motion: the queue lands every jersey at once there.
 */
export function LandingJersey(props: LandingJerseyProps) {
  const { mode, photoUris, stageWidth, onLanded } = props;
  const theme = useKitTheme();
  const style = sortingStageStyle(theme);
  const beats = theme.motion.pileToJersey;
  const ease = useMemo(() => Easing.bezier(...theme.motion.easing.out), [theme]);
  const hero = mode === "hero";

  const deckMiddle = hero ? theme.space.xl + style.deckHeight / 2 : style.listTop / 2;
  const cardHeight = style.cardWidth + theme.size.rowTall;
  const heroMiddle = style.listTop + cardHeight / 2;
  const thumbX = theme.space.lg + (theme.size.avatar.md + theme.space.xl) / 2 - stageWidth / 2;

  const stackY = useSharedValue(deckMiddle - style.deckHeight / 2);
  const stackX = useSharedValue(0);
  const stackScale = useSharedValue(hero ? 1 : style.smallScale);
  const tilt = useSharedValue(1);
  const stackFlip = useSharedValue(1);
  const stackOpacity = useSharedValue(1);
  const cardFlip = useSharedValue(0);
  const cardY = useSharedValue(heroMiddle - cardHeight / 2);
  const cardScale = useSharedValue(1);
  const cardOpacity = useSharedValue(1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: each jersey plays its path once, from mount.
  useEffect(() => {
    const landed = (finished?: boolean) => {
      "worklet";
      if (finished) {
        scheduleOnRN(onLanded);
      }
    };
    if (!hero) {
      const to = { duration: beats.fastFly, easing: ease };
      stackX.set(withTiming(thumbX, to));
      stackY.set(withTiming(style.rowMiddle - style.deckHeight / 2, to));
      stackScale.set(withTiming(0.3, to));
      stackOpacity.set(
        withDelay(beats.fastFly, withTiming(0, { duration: beats.fastStagger }, landed)),
      );
      return;
    }
    const gathered = beats.gather + beats.settle;
    const flipped = gathered + beats.straighten + beats.flip;
    const shown = flipped + beats.open + beats.hold;
    stackY.set(
      withTiming(heroMiddle - style.deckHeight / 2, { duration: beats.gather, easing: ease }),
    );
    stackScale.set(withTiming(0.85, { duration: beats.gather, easing: ease }));
    tilt.set(withDelay(gathered, withTiming(0, { duration: beats.straighten, easing: ease })));
    stackFlip.set(
      withDelay(
        gathered + beats.straighten,
        withTiming(0, { duration: beats.flip, easing: Easing.in(Easing.quad) }),
      ),
    );
    cardFlip.set(withDelay(flipped, withTiming(1, { duration: beats.open, easing: ease })));
    const fly = { duration: beats.fly, easing: Easing.bezier(0.4, 0, 0.2, 1) };
    cardY.set(withDelay(shown, withTiming(style.rowMiddle - cardHeight / 2, fly)));
    cardScale.set(withDelay(shown, withTiming(0.3, fly)));
    // The card stays solid for the first half of its flight and fades in the second, so it hands
    // over to the row growing in where it lands instead of leaving an empty moment between them.
    const fade = { duration: beats.fly / 2, easing: Easing.in(Easing.quad) };
    cardOpacity.set(withDelay(shown + beats.fly / 2, withTiming(0, fade, landed)));
  }, []);

  // The turn is a real quarter turn in depth: the stack turns away, the card turns in. A flat
  // scaleX reads as the photo being squeezed into a sliver.
  const stackStyle = useAnimatedStyle(() => ({
    // Edge-on, the stack is gone: no hairline left standing where the card opens.
    opacity: stackFlip.get() > 0 ? stackOpacity.get() : 0,
    transform: [
      { perspective: TURN_PERSPECTIVE },
      { translateX: stackX.get() },
      { translateY: stackY.get() },
      { scale: stackScale.get() },
      { rotateY: `${(1 - stackFlip.get()) * 90}deg` },
    ],
  }));
  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -8 * tilt.get() }, { rotate: `${-4 * tilt.get()}deg` }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 16 * tilt.get() }, { rotate: `${7 * tilt.get()}deg` }],
  }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardFlip.get() > 0 ? cardOpacity.get() : 0,
    transform: [
      { perspective: TURN_PERSPECTIVE },
      { translateY: cardY.get() },
      { scale: cardScale.get() },
      { rotateY: `${(cardFlip.get() - 1) * 90}deg` },
    ],
  }));

  const [front, back] = photoUris;
  const left = stageWidth / 2;
  return (
    <View
      style={style.overlay}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Animated.View
        style={[
          { position: "absolute", left: left - style.deckWidth / 2, width: style.deckWidth },
          stackStyle,
        ]}
      >
        {[back, front].map((uri, index) =>
          uri ? (
            <Animated.View
              key={uri}
              style={[{ position: "absolute" }, index === 0 ? backStyle : frontStyle]}
            >
              <View style={style.photo}>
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
          ) : null,
        )}
      </Animated.View>
      {hero ? (
        <Animated.View style={[style.card, { left: left - style.cardWidth / 2 }, cardStyle]}>
          {front ? (
            <Image
              source={{ uri: front }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
              style={style.cardPhoto}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View style={style.cardPhoto} />
          )}
          <CardFoot {...props} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** What Vision has delivered so far; each part fades in when it lands. */
function CardFoot({
  title,
  meta,
  season,
  seasonPending,
  crestName,
  crestUri,
  crestHeaders,
  reading,
  asks,
}: LandingJerseyProps) {
  const theme = useKitTheme();
  const style = sortingStageStyle(theme);
  const fade = { animationName: { from: { opacity: 0 } }, animationDuration: theme.motion.land };

  return (
    <View style={style.cardFoot}>
      {crestName ? (
        <Animated.View key={crestName} style={fade}>
          <Crest uri={crestUri} headers={crestHeaders} name={crestName} size="md" />
        </Animated.View>
      ) : (
        <View style={style.crestSlot} />
      )}
      <View style={style.cardText}>
        <Animated.View key={title} style={fade}>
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
      </View>
      {season ? (
        <Animated.View key={season} style={fade}>
          {seasonPending ? (
            <Text variant="caption" color="contentSecondary">
              {season}
            </Text>
          ) : (
            <Text variant="seasonSm">{season}</Text>
          )}
        </Animated.View>
      ) : asks ? (
        <StatusPill label={asks} />
      ) : null}
    </View>
  );
}
