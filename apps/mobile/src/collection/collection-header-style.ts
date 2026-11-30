import type { Theme } from "@/kit-theme/theme";

/** Title and count on the left; the grid and rail switch and capture on the right. */
export function collectionHeaderStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      justifyContent: "space-between" as const,
    },
    title: { flexShrink: 1 },
    controls: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingRight: theme.space.lg,
      paddingBottom: theme.space.md,
    },
  };
}
