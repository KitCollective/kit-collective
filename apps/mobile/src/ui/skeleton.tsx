import Animated from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { type SkeletonShape, skeletonStyle } from "./skeleton-style";

export function Skeleton({ shape }: { shape: SkeletonShape }) {
  const theme = useKitTheme();
  const style = skeletonStyle(theme, { shape });

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        ...style.box,
        animationName: { from: { opacity: 1 }, to: { opacity: style.pulseTo } },
        animationDuration: style.pulseDuration,
        animationIterationCount: "infinite",
        animationDirection: "alternate",
      }}
    />
  );
}
