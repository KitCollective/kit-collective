import type { Theme } from "@/kit-theme/theme";

export function choiceRowStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.row + theme.space.sm,
      marginHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    main: { flex: 1 },
  };
}
