import type { Theme } from "@/kit-theme/theme";

export function sourceSheetStyle(theme: Theme) {
  return {
    group: {
      borderWidth: 1,
      borderColor: theme.color.borderSubtle,
      borderRadius: theme.radius.md,
      overflow: "hidden" as const,
    },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.row,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
    },
    rowDivider: { borderTopWidth: 1, borderTopColor: theme.color.borderSubtle },
    rowPressed: { backgroundColor: theme.color.fillSecondary },
    rowBody: { flex: 1, gap: theme.space.xxs },
  };
}
