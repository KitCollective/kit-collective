import { Image, View } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { photoDeckStyle } from "./photo-deck-style";

export type PhotoDeckProps = {
  /** Oldest first: the last one lies on top. */
  uris: string[];
  /** How many photos were laid before the first of `uris`, so each keeps its tilt. */
  before: number;
  testID?: string;
};

/** Photos laid on a deck as they are made ready. Reduce motion keeps the deck still. */
export function PhotoDeck({ uris, before, testID }: PhotoDeckProps) {
  const theme = useKitTheme();
  const style = photoDeckStyle(theme);
  const easing = cubicBezier(...theme.motion.easing.out);

  return (
    <View
      testID={testID}
      style={style.deck}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {uris.map((uri, index) => {
        const tilt = style.tilt(before + index);
        const lands = style.lands(tilt);
        return (
          <Animated.View
            key={uri}
            style={{
              ...style.card,
              transform: [{ rotate: `${tilt}deg` }],
              ...(lands
                ? {
                    animationName: { from: lands.from },
                    animationDuration: lands.duration,
                    animationTimingFunction: easing,
                  }
                : null),
            }}
          >
            <Image source={{ uri }} style={style.image} accessibilityIgnoresInvertColors />
          </Animated.View>
        );
      })}
    </View>
  );
}
