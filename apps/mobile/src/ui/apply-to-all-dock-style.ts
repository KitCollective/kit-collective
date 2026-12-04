import type { Theme } from "@/kit-theme/theme";

export function applyToAllDockStyle(theme: Theme, { bottomInset }: { bottomInset: number }) {
  return {
    panel: {
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.lg,
      paddingBottom: Math.max(bottomInset, theme.space.lg),
      borderTopLeftRadius: theme.radius.xl,
      borderTopRightRadius: theme.radius.xl,
      backgroundColor: theme.color.surface,
      ...theme.elevation.overlay,
    },
    heading: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "baseline" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.sm,
    },
    section: { gap: theme.space.xs },
    bar: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.md,
    },
    title: { flexShrink: 1 },
  };
}
