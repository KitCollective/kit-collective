import { useEffect } from "react";
import { Image, View } from "react-native";
import Animated from "react-native-reanimated";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { hungUpSceneStyle } from "./hung-up-scene-style";
import { jerseyPhotoImageStyle } from "./jersey-photo-style";

export type HungUpSceneProps = {
  /** What a screen reader says for the whole rail. */
  label: string;
  jerseys: ReadonlyArray<{ key: string; uri: string; label: string }>;
};

/** The jerseys just saved, dropping onto the clothes rail one after the other. */
export function HungUpScene({ label, jerseys }: HungUpSceneProps) {
  const theme = useKitTheme();
  const style = hungUpSceneStyle(theme, jerseys.length);

  // Landing when the first jersey is in place, success when the last hangs still. Once: the
  // theme is the same object until appearance or reduce motion changes.
  const { landedAfter, doneAfter } = style;
  useEffect(() => {
    const timers = [
      setTimeout(() => performHaptic(theme, "landing"), landedAfter),
      setTimeout(() => performHaptic(theme, "success"), doneAfter),
    ];
    return () => timers.forEach(clearTimeout);
  }, [theme, landedAfter, doneAfter]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={[label, ...jerseys.map((jersey) => jersey.label)].join(". ")}
      style={style.container}
    >
      <View style={style.line} />
      <View style={style.row}>
        {jerseys.map((jersey, index) => (
          <Animated.View key={jersey.key} style={[style.slice, style.landing(index)]}>
            <Image
              source={{ uri: jersey.uri }}
              resizeMode="cover"
              style={jerseyPhotoImageStyle}
              accessibilityIgnoresInvertColors
            />
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
