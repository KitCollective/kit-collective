import type { Theme } from "@/kit-theme/theme";

/** Marks with their names in one row that scrolls sideways. No box, no fill. */
export function teamRowStyle(theme: Theme) {
  return {
    row: { paddingHorizontal: theme.space.lg, gap: theme.space.sm },
    team: {
      minWidth: theme.size.crest.xl + theme.space.xl,
      maxWidth: theme.size.crest.xl + theme.space.xxxl,
      alignItems: "center" as const,
      gap: theme.space.sm,
    },
  };
}
