import type { Theme } from "@/kit-theme/theme";

/**
 * Side chips (docs/design-system.md, Revision 2026-12-03 · Samling 2.1, A): "Alle N" in
 * `fill.primary`, then one `fill.secondary` chip per side with crest, name and count, in a
 * row that scrolls sideways.
 */
export function sideChipsStyle(theme: Theme) {
  return {
    content: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.md,
    },
    target: { minHeight: theme.size.hitTarget, justifyContent: "center" as const },
    chip: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.hitTarget - theme.space.xs,
      paddingHorizontal: theme.space.md,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    selected: { backgroundColor: theme.color.fillPrimary },
  };
}
