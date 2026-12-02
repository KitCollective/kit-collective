import type { Theme } from "@/kit-theme/theme";

/** Two columns of Jersey tiles, one with large text. */
export function jerseyGridStyle(theme: Theme) {
  return {
    grid: { paddingHorizontal: theme.space.lg, gap: theme.space.lg },
    row: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: theme.space.md },
    cell: { flex: 1 },
  };
}
