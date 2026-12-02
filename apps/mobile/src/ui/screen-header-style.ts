import type { Theme } from "@/kit-theme/theme";

export function screenHeaderStyle(theme: Theme) {
  return {
    container: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.md,
      gap: theme.space.md,
    },
    titleRow: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      flexShrink: 1,
      gap: theme.space.xs,
    },
    /** Lets the title be fitted to the row, so a word is never split. */
    titleText: { flexShrink: 1 },
    drill: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      paddingHorizontal: theme.space.xs,
      paddingBottom: theme.space.sm,
      gap: theme.space.xs,
    },
    drillTitle: { flex: 1 },
  };
}
