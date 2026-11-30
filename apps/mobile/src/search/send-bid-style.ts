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
  };
}
