import type { Theme } from "@/kit-theme/theme";

const COLUMNS = 3;

export function bulkGridStyle(theme: Theme, { windowWidth }: { windowWidth: number }) {
  const side = theme.space.lg;
  const gap = theme.space.sm;
  // Rounded down, so three never wrap to two on a fraction of a point.
  const cell = Math.floor((windowWidth - side * 2 - gap * (COLUMNS - 1)) / COLUMNS);

  return {
    grid: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      gap,
      paddingHorizontal: side,
    },
    cell: { width: cell },
  };
}
