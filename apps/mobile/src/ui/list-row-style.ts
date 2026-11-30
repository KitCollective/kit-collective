import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "./text-style";

export type ListRowTone = "neutral" | "danger";

export function listRowStyle(
  theme: Theme,
  { tone, twoLines, flush = false }: { tone: ListRowTone; twoLines: boolean; flush?: boolean },
) {
  const titleColor: TextColor = tone === "danger" ? "danger" : "contentPrimary";

  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: twoLines ? theme.size.rowTall : theme.size.row,
      marginHorizontal: flush ? 0 : theme.space.lg,
      paddingVertical: theme.space.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    main: { flex: 1, gap: theme.space.xxs },
    trailing: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.sm },
    titleColor,
  };
}
