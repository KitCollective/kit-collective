import type { Theme } from "@/kit-theme/theme";

export function wishlistListStyle(theme: Theme) {
  return {
    list: { flex: 1 },
    heading: {
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    lapsed: {
      gap: theme.space.xs,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.xl - theme.space.xs,
      backgroundColor: theme.color.fillSecondary,
    },
    lapsedAction: { paddingTop: theme.space.md },
    empty: { paddingTop: theme.space.xxxl, gap: theme.space.xl },
    emptyTitle: { paddingHorizontal: theme.space.lg },
    loading: {
      row: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: theme.space.md,
        minHeight: theme.size.rowTall,
        paddingHorizontal: theme.space.lg,
      },
      lines: { flex: 1, gap: theme.space.sm },
      shortLine: { width: "50%" as const },
      longLine: { width: "80%" as const },
    },
  };
}
