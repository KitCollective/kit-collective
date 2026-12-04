import type { Theme } from "@/kit-theme/theme";
import { isLargeText } from "@/ui/large-text";

/**
 * Three seasons a row (Samling 2.1 C). With large text one, as Samling's grid: at AX3 two
 * columns broke "Ønsket" inside the word.
 */
export function seasonColumns(fontScale: number): 1 | 3 {
  return isLargeText(fontScale) ? 1 : 3;
}

export function sidePageStyle(theme: Theme) {
  return {
    content: {
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.sm,
      gap: theme.space.xl,
    },
    block: { gap: theme.space.md },
    progress: { gap: theme.space.xs },
    count: { flexDirection: "row" as const, alignItems: "baseline" as const },
    grid: { gap: theme.space.md },
    row: { flexDirection: "row" as const, gap: theme.space.sm },
    tileRow: { flexDirection: "row" as const, gap: theme.space.md },
    cell: { flex: 1, gap: theme.space.xs },
    missing: {
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    // Trøjerummet has no `content.muted`; the outline is a drawing, not text.
    hangerColor: theme.color.contentDisabled,
    tiles: { gap: theme.space.lg },
  };
}
