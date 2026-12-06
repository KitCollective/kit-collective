import type { Theme } from "@/kit-theme/theme";

export function questionPanelStyle(
  theme: Theme,
  { bottomInset, largeText = false }: { bottomInset: number; largeText?: boolean },
) {
  return {
    panel: {
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.lg,
      paddingBottom: Math.max(bottomInset, theme.space.lg),
      borderTopLeftRadius: theme.radius.xl,
      borderTopRightRadius: theme.radius.xl,
      backgroundColor: theme.color.fillSecondary,
    },
    /**
     * With large text the button leaves the question's row for a line of its own (Large text,
     * rule 6): beside it the question had a third of the width and broke mid-word.
     */
    heading: {
      flexDirection: largeText ? ("column" as const) : ("row" as const),
      alignItems: largeText ? ("flex-start" as const) : ("center" as const),
      gap: theme.space.md,
    },
    question: largeText ? { alignSelf: "stretch" as const } : { flex: 1 },
  };
}
