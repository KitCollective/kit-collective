import type { Theme } from "@/kit-theme/theme";

/**
 * Title and count on the left; the grid and rail switch and capture on the right.
 * With large text the title takes the whole row and the controls go under it.
 */
export function collectionHeaderStyle(
  theme: Theme,
  { largeText = false }: { largeText?: boolean } = {},
) {
  return {
    row: {
      flexDirection: largeText ? ("column" as const) : ("row" as const),
      alignItems: largeText ? ("stretch" as const) : ("flex-start" as const),
      justifyContent: "space-between" as const,
    },
    title: largeText ? {} : { flexShrink: 1 },
    controls: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingLeft: largeText ? theme.space.lg : 0,
      paddingRight: theme.space.lg,
      paddingBottom: theme.space.md,
    },
  };
}
