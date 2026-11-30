import type { Theme } from "@/kit-theme/theme";

/** The crest bar's shape while the collection is on its way. */
export function crestSkeletonRowStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      gap: theme.space.lg,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
    },
    dot: {
      width: theme.size.crest.lg,
      height: theme.size.crest.lg,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    pulseTo: theme.motion.pulse.opacity,
    pulseDuration: theme.motion.pulse.duration,
  };
}
