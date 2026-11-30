import type { ReactNode } from "react";
import Animated, { cubicBezier } from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";

/**
 * Fades its content in, rising a little when `rise` is set: the "Bud accepted" moment. With
 * `active` off it is still, so a thread that already has the answer does not move on open.
 */
export function Appear({
  active,
  rise = false,
  children,
}: {
  active: boolean;
  rise?: boolean;
  children: ReactNode;
}) {
  const { motion } = useKitTheme();

  if (!active) {
    return <>{children}</>;
  }

  return (
    <Animated.View
      style={{
        animationName: {
          from: { opacity: 0, transform: [{ translateY: rise ? motion.distance.rise : 0 }] },
          to: { opacity: 1, transform: [{ translateY: 0 }] },
        },
        animationDuration: motion.duration.base,
        animationTimingFunction: cubicBezier(...motion.easing.out),
      }}
    >
      {children}
    </Animated.View>
  );
}
