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

/**
 * Whether every label, with its cell padding, fits side by side inside the track. Widths are
 * measured on screen, so the answer follows the text size the Collector has chosen. Until every
 * label has been measured the answer is yes.
 */
export function segmentsFitOneRow(input: {
  trackWidth: number | null;
  /** The measured width of each label, or null while it has not been measured. */
  labelWidths: readonly (number | null)[];
  cellPaddingHorizontal: number;
  trackPadding: number;
}): boolean {
  const { trackWidth, labelWidths, cellPaddingHorizontal, trackPadding } = input;
  if (trackWidth === null) {
    return true;
  }
  let needed = 2 * trackPadding;
  for (const width of labelWidths) {
    if (width === null) {
      return true;
    }
    needed += Math.ceil(width) + 2 * cellPaddingHorizontal;
  }
  return needed <= trackWidth;
}

export function segmentedControlStyle(
  theme: Theme,
  { kind, stacked = false }: { kind: SegmentKind; stacked?: boolean },
) {
  return {
    track: {
      flexDirection: stacked ? ("column" as const) : ("row" as const),
      padding: theme.space.xxs,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.fillSecondary,
    },
    cell: {
      minHeight: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: theme.space.lg,
      // Stacked rows hold large text, which may take two lines: room above and below it.
      ...(stacked ? { paddingVertical: theme.space.sm } : {}),
      borderRadius: theme.radius.sm,
    },
    /** What the fit is measured with; the same numbers the track and the cell use. */
    fit: { cellPaddingHorizontal: theme.space.lg, trackPadding: theme.space.xxs },
    selected: {
      backgroundColor: theme.scheme === "dark" ? theme.color.fillTertiary : theme.color.surface,
      ...theme.elevation.selected,
    },
    labelVariant: kind === "number" ? ("seasonSm" as const) : ("headingSm" as const),
  };
}
