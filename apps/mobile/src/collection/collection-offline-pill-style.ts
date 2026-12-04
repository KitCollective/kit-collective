import type { Theme } from "@/kit-theme/theme";

/**
 * The offline pill: a small `fill.secondary` capsule with an `attention` dot (the token that
 * replaced `warning`). Heights are minimums, so the label grows with Dynamic Type.
 */
export function collectionOfflinePillStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    pill: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.space.xl,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.xxs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    dot: {
      width: theme.space.sm,
      minHeight: theme.space.sm,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.attention,
    },
  };
}
