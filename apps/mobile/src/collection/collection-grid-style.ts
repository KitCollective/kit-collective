import type { Theme } from "@/kit-theme/theme";

/** Two columns of tiles, shared by the grid and its loading shape. */
export function collectionGridStyle(theme: Theme) {
  return {
    content: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.sm, gap: theme.space.lg },
    row: { flexDirection: "row" as const, gap: theme.space.md },
    cell: { flex: 1, gap: theme.space.sm },
    heading: {
      flexDirection: "row" as const,
      alignItems: "baseline" as const,
      gap: theme.space.sm,
      paddingTop: theme.space.sm,
    },
    /** The team a crest picked: the count is raised beside its name. */
    filterHeading: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      gap: theme.space.xs,
    },
    longLine: { width: "75%" as const },
    shortLine: { width: "40%" as const },
  };
}
