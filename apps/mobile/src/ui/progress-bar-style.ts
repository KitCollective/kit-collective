import type { Theme } from "@/kit-theme/theme";

export function progressBarStyle(theme: Theme) {
  return {
    track: {
      alignSelf: "stretch" as const,
      height: theme.space.xs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillTertiary,
      overflow: "hidden" as const,
    },
    fill: {
      height: theme.space.xs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillPrimary,
    },
    duration: theme.motion.reduced ? 0 : theme.motion.duration.base,
  };
}

/** Share done, from 0 to 1. Nothing to do counts as nothing done. */
export function progressValue(done: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, done / total));
}
