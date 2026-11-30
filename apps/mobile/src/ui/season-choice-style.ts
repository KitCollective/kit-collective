import type { Theme } from "@/kit-theme/theme";

export function seasonChoiceStyle(theme: Theme, { suggested }: { suggested: boolean }) {
  return {
    cell: {
      minHeight: theme.size.rowTall,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderRadius: theme.radius.lg,
      borderWidth: theme.space.xxs,
      // Vision's guess is outlined, never filled: nothing is chosen for the Collector.
      borderColor: suggested ? theme.color.contentPrimary : "transparent",
      backgroundColor: suggested ? theme.color.surface : theme.color.fillSecondary,
    },
    row: { flexDirection: "row" as const, gap: theme.space.sm },
    item: { flex: 1 },
  };
}
