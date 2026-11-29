import type { Theme } from "@/kit-theme/theme";

export function jerseyBidRowStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.md,
      minHeight: theme.space.xxxl,
      marginHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
      borderTopWidth: 1,
      borderTopColor: theme.color.borderSubtle,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    text: { flex: 1 },
    action: { borderBottomWidth: theme.size.rail, borderBottomColor: theme.color.attention },
  };
}
