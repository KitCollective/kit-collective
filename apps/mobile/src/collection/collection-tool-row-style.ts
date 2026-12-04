import type { Theme } from "@/kit-theme/theme";

/**
 * Samling's tool row (docs/design-system.md, Revision 2026-12-03 · Samling 2.1, A): one row of
 * `fill.secondary` pills, 40 high, each inside a 44 target. The search field takes the room
 * that is left; with large text the row wraps and the field gets a line of its own.
 */
export function collectionToolRowStyle(theme: Theme) {
  const pill = theme.size.hitTarget - theme.space.xs;
  const body = theme.type.body;

  return {
    row: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      columnGap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    search: {
      flexGrow: 1,
      flexBasis: theme.size.hitTarget * 3,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: pill,
      paddingHorizontal: theme.space.md,
      marginVertical: (theme.size.hitTarget - pill) / 2,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    input: {
      flex: 1,
      minHeight: pill,
      paddingVertical: 0,
      fontFamily: body.fontFamily,
      fontSize: body.fontSize,
      color: theme.color.contentPrimary,
    },
    placeholderColor: theme.color.contentSecondary,
    /** The clear cross is small inside the pill; its slop keeps a 44 target. */
    clearSlop: (theme.size.hitTarget - theme.space.lg) / 2,
    target: { minHeight: theme.size.hitTarget, justifyContent: "center" as const },
    pill: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.xs,
      minHeight: pill,
      paddingHorizontal: theme.space.md,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    /** An active filter: the chosen-chip look, with a cross that takes it off. */
    activePill: { backgroundColor: theme.color.fillPrimary },
  };
}

/** The sort menu's rows: one per sort, the chosen one ticked. */
export function sortMenuStyle(theme: Theme) {
  return {
    row: {
      minHeight: theme.size.row,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    last: { borderBottomColor: "transparent" },
  };
}
