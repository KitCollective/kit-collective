import Animated from "react-native-reanimated";
import { crestSkeletonRowStyle } from "@/collection/crest-skeleton-row-style";
import { useKitTheme } from "@/kit-theme";

const DOTS = ["all", "first", "second", "third", "fourth", "fifth"];

export function CrestSkeletonRow() {
  const style = crestSkeletonRowStyle(useKitTheme());

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        ...style.row,
        animationName: { from: { opacity: 1 }, to: { opacity: style.pulseTo } },
        animationDuration: style.pulseDuration,
        animationIterationCount: "infinite",
        animationDirection: "alternate",
      }}
    >
      {DOTS.map((dot) => (
        <Animated.View key={dot} style={style.dot} />
      ))}
    </Animated.View>
  );
}
