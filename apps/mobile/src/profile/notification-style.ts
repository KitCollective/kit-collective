import type { Theme } from "@/kit-theme/theme";

/** Topic on the left, the Push and Mail switches in two lanes of one width. */
export function notificationStyle(theme: Theme) {
  const lane = { width: theme.size.switch.width, alignItems: "center" as const };
  return {
    columns: {
      flexDirection: "row" as const,
      justifyContent: "flex-end" as const,
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
    },
    lane,
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.row,
      marginHorizontal: theme.space.lg,
      paddingVertical: theme.space.xs,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    title: { flex: 1 },
    always: { paddingHorizontal: theme.space.lg },
    blocked: {
      gap: theme.space.sm,
      padding: theme.space.lg,
      backgroundColor: theme.color.fillSecondary,
    },
    blockedAction: { paddingTop: theme.space.xs },
  };
}
