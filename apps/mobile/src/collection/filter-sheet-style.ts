import type { Theme } from "@/kit-theme/theme";

/** The chip groups take at most this share of the screen; the button stays below them. */
export const FILTER_SHEET_GROUPS_MAX = 0.5;

/**
 * The sheet "Filtrér" (docs/design-system.md, Revision 2026-12-03 · Samling 2.1, B): three
 * groups of `filter` chips that wrap at large text, then the primary button. A chip is
 * `fill.secondary`, chosen `fill.primary`, at least 44 high.
 */
export function filterSheetStyle(theme: Theme) {
  return {
    groups: { gap: theme.space.lg, paddingBottom: theme.space.sm },
    group: { gap: theme.space.sm },
    chips: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: theme.space.sm },
    chip: {
      minHeight: theme.size.hitTarget,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: theme.space.lg,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    chipSelected: { backgroundColor: theme.color.fillPrimary },
    chipPressed: { opacity: 0.9 },
    apply: { paddingTop: theme.space.sm },
  };
}
