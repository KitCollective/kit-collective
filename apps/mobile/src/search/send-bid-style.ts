import type { Theme } from "@/kit-theme/theme";

export function sendBidStyle(theme: Theme) {
  return {
    summary: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      marginHorizontal: theme.space.lg,
      paddingBottom: theme.space.lg,
      borderBottomColor: theme.color.borderSubtle,
    },
    text: { flex: 1, gap: theme.space.xxs },
    // Tight, so the note row stays above the dock while the number pad is open.
    amount: { paddingTop: theme.space.sm, gap: theme.space.sm },
    // Wraps only when large text leaves no room for the three in one row.
    chips: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      justifyContent: "center" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
    },
    note: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.row,
      marginHorizontal: theme.space.lg,
      borderTopColor: theme.color.borderSubtle,
      borderBottomColor: theme.color.borderSubtle,
    },
    noteText: { flex: 1 },
  };
}
