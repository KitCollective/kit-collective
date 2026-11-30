import type { Theme } from "@/kit-theme/theme";

export function questionPanelStyle(theme: Theme, { bottomInset }: { bottomInset: number }) {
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
    heading: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
    },
    question: { flex: 1 },
  };
}
