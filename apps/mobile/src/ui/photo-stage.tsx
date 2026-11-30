import { useState } from "react";
import { Image, type ImageSourcePropType, View } from "react-native";
import Animated from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { jerseyPhotoImageStyle } from "./jersey-photo-style";
import { photoStageStyle } from "./photo-stage-style";

export type PhotoStageProps = {
  source?: ImageSourcePropType;
  /** A line passes over the photo while it is being read. Still with reduce motion. */
  scanning?: boolean;
  failed?: boolean;
  /** What the photo shows, for screen readers. */
  label?: string;
  testID?: string;
};

/** The one large photo of a screen that reads or shows a jersey. */
export function PhotoStage({
  source,
  scanning = false,
  failed = false,
  label,
  testID,
}: PhotoStageProps) {
  const theme = useKitTheme();
  const style = photoStageStyle(theme, { failed });
  const [height, setHeight] = useState(0);
  const showsScan = scanning && !theme.motion.reduced && height > 0;

  return (
    <View
      testID={testID}
      accessible={label !== undefined}
      accessibilityRole={label === undefined ? undefined : "image"}
      accessibilityLabel={label}
      style={style.frame}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {source ? <Image source={source} resizeMode="cover" style={jerseyPhotoImageStyle} /> : null}
      {showsScan ? (
        <Animated.View
          pointerEvents="none"
          style={{
            ...style.scanLine,
            animationName: {
              from: { transform: [{ translateY: 0 }] },
              to: { transform: [{ translateY: height }] },
            },
            animationDuration: style.scanDuration,
            animationIterationCount: "infinite",
            animationTimingFunction: "linear",
          }}
        />
      ) : null}
    </View>
  );
}
