import type { Theme } from "@/kit-theme/theme";

/** A wish still searching: one hairline row, no card. */
export function wishRowStyle(theme: Theme) {
  return {
    // A minimum, never a fixed height: the lines grow with Dynamic Type.
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.rowTall,
      marginHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
      borderTopWidth: 1,
      borderTopColor: theme.color.borderSubtle,
    },
    main: {
      flex: 1,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
    },
    text: { flex: 1, gap: theme.space.xxs },
  };
}
