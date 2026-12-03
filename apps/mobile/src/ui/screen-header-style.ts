import type { Theme } from "@/kit-theme/theme";

/**
 * How a DrillHeader sets its title. A page about a side or a collector (a mark or a line under the
 * name) carries the name in print, fitted to the row; any other sub-page keeps the heading.
 */
export function drillHeaderTitle({
  hasMark,
  hasCaption,
}: {
  hasMark: boolean;
  hasCaption: boolean;
}) {
  return hasMark || hasCaption
    ? { variant: "screenTitleSm" as const, numberOfLines: 1, fit: true }
    : { variant: "heading" as const, numberOfLines: 2, fit: false };
}

export function screenHeaderStyle(theme: Theme) {
  return {
    container: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.md,
      gap: theme.space.md,
    },
    titleRow: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      flexShrink: 1,
      gap: theme.space.xs,
    },
    /** Lets the title be fitted to the row, so a word is never split. */
    titleText: { flexShrink: 1 },
    // The back button keeps the screen's inset, as on a tab place's header.
    drill: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
      gap: theme.space.md,
    },
    /** The crest or avatar and the title, beside the back button. */
    drillIdentity: {
      flex: 1,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
    },
    drillTitle: { flex: 1 },
  };
}
