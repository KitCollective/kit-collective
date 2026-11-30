import type { Theme } from "@/kit-theme/theme";

/** Actions held at the bottom of a page below Søg. */
export function searchDockStyle(
  theme: Theme,
  { bottomInset, hairline }: { bottomInset: number; hairline: boolean },
) {
  return {
    screen: { flex: 1 },
    dock: {
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.md,
      paddingBottom: Math.max(bottomInset, theme.space.md),
      backgroundColor: theme.color.canvas,
      ...(hairline ? { borderTopColor: theme.color.borderSubtle } : {}),
    },
    row: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.md },
    primary: { flex: 1 },
    square: {
      width: theme.size.button,
      height: theme.size.button,
      borderRadius: theme.radius.lg,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: theme.color.fillSecondary,
    },
  };
}
