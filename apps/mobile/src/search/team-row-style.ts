import type { Theme } from "@/kit-theme/theme";

/** Marks with their names in one row that scrolls sideways. No box, no fill. */
export function teamRowStyle(theme: Theme, { largeText = false }: { largeText?: boolean } = {}) {
  return {
    row: { paddingHorizontal: theme.space.lg, gap: theme.space.sm },
    team: largeText
      ? { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.md }
      : {
          minWidth: theme.size.crest.xl + theme.space.xl,
          maxWidth: theme.size.crest.xl + theme.space.xxxl,
          alignItems: "center" as const,
          gap: theme.space.sm,
        },
    name: largeText ? { flex: 1 } : undefined,
    list: { paddingHorizontal: theme.space.lg, gap: theme.space.sm },
  };
}
