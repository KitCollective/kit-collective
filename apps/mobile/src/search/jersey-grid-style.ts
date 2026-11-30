import type { Theme } from "@/kit-theme/theme";

/** Two columns of Jersey tiles. */
export function jerseyGridStyle(theme: Theme) {
  return {
    grid: { paddingHorizontal: theme.space.lg, gap: theme.space.lg },
    row: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: theme.space.md },
    cell: { flex: 1 },
  };
}

export function jerseyPairs<T>(items: T[]): T[][] {
  return items.flatMap((item, index) =>
    index % 2 === 0 ? [[item, ...items.slice(index + 1, index + 2)]] : [],
  );
}
