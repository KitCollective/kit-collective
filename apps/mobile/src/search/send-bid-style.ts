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
    amount: { paddingTop: theme.space.xl, alignItems: "center" as const },
    // Wraps only when large text leaves no room for the three in one row.
    chips: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      justifyContent: "center" as const,
      gap: theme.space.sm,
      marginTop: theme.space.lg,
      paddingHorizontal: theme.space.lg,
    },
    note: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.row,
      marginTop: theme.space.lg,
      marginHorizontal: theme.space.lg,
      borderTopColor: theme.color.borderSubtle,
      borderBottomColor: theme.color.borderSubtle,
    },
    noteText: { flex: 1 },
  };
}
