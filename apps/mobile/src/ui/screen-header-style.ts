import type { Theme } from "@/kit-theme/theme";

/**
 * How a DrillHeader sets its title. A page about a side or a collector (a mark or a line under the
 * name) carries the name in print; any other sub-page keeps the heading. Both wrap to a second
 * line rather than shrink (Large text, rule 4).
 */
export function drillHeaderTitle({
  hasMark,
  hasCaption,
}: {
  hasMark: boolean;
  hasCaption: boolean;
}) {
  return {
    variant: hasMark || hasCaption ? ("screenTitleSm" as const) : ("heading" as const),
    numberOfLines: 2,
  };
}

/**
 * Keeps a top row's round button, mark and action on the title's first line when the title wraps.
 * Each sits centred in a slot as tall as that line (at least a hit target), and the title moves
 * down by what the slot is taller than its line. `middle` is from `firstLineMiddle`.
 */
export function firstLineSlots(theme: Theme, middle: number) {
  const band = Math.max(2 * middle, theme.size.hitTarget);
  return {
    slot: { minHeight: band, justifyContent: "center" as const },
    title: { paddingTop: band / 2 - middle },
  };
}

export function screenHeaderStyle(theme: Theme) {
  return {
    container: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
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
    /** Lets a long title wrap within the row instead of pushing the action off it. */
    titleText: { flexShrink: 1 },
    // The back button keeps the screen's inset, as on a tab place's header.
    drill: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
      gap: theme.space.md,
    },
    /** The crest or avatar and the title, beside the back button. */
    drillIdentity: {
      flex: 1,
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      gap: theme.space.md,
    },
    drillTitle: { flex: 1 },
  };
}
