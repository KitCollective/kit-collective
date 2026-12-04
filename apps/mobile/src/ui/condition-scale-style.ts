import type { Theme } from "@/kit-theme/theme";

export function conditionScaleStyle(theme: Theme) {
  return {
    stars: {
      flexDirection: "row" as const,
      alignSelf: "flex-start" as const,
    },
    /** Every star is its own hit target. */
    star: {
      width: theme.size.hitTarget,
      minHeight: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    /** The filled glyph sits over the outline of the same star. */
    fill: {
      position: "absolute" as const,
    },
    glyph: theme.space.xxl,
    filledColor: theme.color.contentPrimary,
    outlineColor: theme.color.contentSecondary,
    reading: {
      flexDirection: "row" as const,
      alignItems: "baseline" as const,
      flexWrap: "wrap" as const,
      columnGap: theme.space.sm,
      paddingTop: theme.space.xs,
      paddingHorizontal: theme.space.xs,
    },
    /** The star under the finger grows this much; reduce motion keeps it still. */
    activeScale: theme.motion.reduced ? 1 : 1.1,
    settle: theme.motion.spring.settle,
    /** The number and word dip to this and fade back when the value changes. */
    fadeFrom: 0.4,
  };
}
