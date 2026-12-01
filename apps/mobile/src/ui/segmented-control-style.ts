import type { Theme } from "@/kit-theme/theme";

export type SegmentKind = "text" | "number";

/**
 * How the cells take the row. `true`: equal cells across the whole row. `"byLabel"`: the cells
 * share the row and a longer label takes more of it. `false`: as wide as the words.
 */
export type SegmentGrow = boolean | "byLabel";

export function segmentCellGrow(grow: SegmentGrow) {
  if (grow === "byLabel") {
    return { flexGrow: 1, flexBasis: "auto" as const };
  }
  return grow ? { flex: 1 } : null;
}

export function segmentedControlStyle(theme: Theme, { kind }: { kind: SegmentKind }) {
  return {
    track: {
      flexDirection: "row" as const,
      padding: theme.space.xxs,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.fillSecondary,
    },
    cell: {
      minHeight: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: theme.space.lg,
      borderRadius: theme.radius.sm,
    },
    selected: {
      backgroundColor: theme.scheme === "dark" ? theme.color.fillTertiary : theme.color.surface,
      ...theme.elevation.selected,
    },
    labelVariant: kind === "number" ? ("seasonSm" as const) : ("headingSm" as const),
  };
}
