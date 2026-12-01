import type { Theme } from "@/kit-theme/theme";

/** One slice of the `strip`: hanging from the rail, so only its bottom corners are round. */
export function stripSliceStyle(theme: Theme) {
  return {
    height: theme.size.button * 4,
    borderBottomLeftRadius: theme.radius.sm,
    borderBottomRightRadius: theme.radius.sm,
  };
}

/** `JerseyRail` `strip`: the rail line and the slices under it, edge to edge. */
export function jerseyRailStripStyle(theme: Theme) {
  return {
    rail: { height: theme.size.rail, backgroundColor: theme.color.rail },
    row: { flexDirection: "row" as const, gap: theme.space.xxs },
    /** One of five places; an empty one holds its width, so the slices never widen. */
    place: { flex: 1 },
    slice: {
      ...stripSliceStyle(theme),
      overflow: "hidden" as const,
      backgroundColor: theme.color.fillSecondary,
    },
    photo: { width: "100%" as const, height: "100%" as const },
  };
}
