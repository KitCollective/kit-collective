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
  };
}
