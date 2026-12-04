import type { Theme } from "@/kit-theme/theme";

/**
 * Whether a picker row puts its label above its value: when label, value, chevron and the gaps
 * between them do not fit one line, so the value would make the label wrap. Widths are measured
 * on screen, so the answer follows the Collector's text size. Until all three are measured the
 * row stays one line.
 */
export function pickerRowStacks(input: {
  rowWidth: number | null;
  /** The label's width on one line. */
  labelWidth: number | null;
  /** The value's width on one line. */
  valueWidth: number | null;
  gap: number;
  chevronWidth: number;
}): boolean {
  const { rowWidth, labelWidth, valueWidth, gap, chevronWidth } = input;
  if (rowWidth === null || labelWidth === null || valueWidth === null) {
    return false;
  }
  return Math.ceil(labelWidth) + Math.ceil(valueWidth) + 2 * gap + chevronWidth > rowWidth;
}

export function wishFormStyle(
  theme: Theme,
  { disabled, stacked = false }: { disabled: boolean; stacked?: boolean },
) {
  return {
    body: { flex: 1 },
    rows: { paddingHorizontal: theme.space.lg },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.row,
      paddingVertical: theme.space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    /** Label and value: side by side, or the label above the value. */
    rowContent: stacked
      ? { flex: 1, flexDirection: "column" as const, gap: theme.space.xxs }
      : {
          flex: 1,
          flexDirection: "row" as const,
          alignItems: "center" as const,
          justifyContent: "space-between" as const,
          gap: theme.space.sm,
        },
    /**
     * Label or value, as wide as its words: side by side it does not shrink, so its measured width
     * is its one-line width; stacked it may still wrap at a space inside the row.
     */
    rowText: stacked
      ? { alignSelf: "flex-start" as const, maxWidth: "100%" as const }
      : { flexShrink: 0 },
    /** What the fit is measured with; the same numbers the row and its chevron use. */
    pickerFit: { gap: theme.space.sm, chevronWidth: theme.space.lg },
    labelColor: disabled ? ("contentDisabled" as const) : ("contentPrimary" as const),
    valueColor: disabled ? ("contentDisabled" as const) : ("contentPrimary" as const),
    unsetColor: disabled ? ("contentDisabled" as const) : ("contentSecondary" as const),
    field: {
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.xl - theme.space.xs,
    },
    matches: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingBottom: theme.space.md,
    },
    matchesAfterPhotos: { flex: 1, paddingLeft: theme.space.xs },
    matchesAlone: { flex: 1 },
    dock: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.sm },
    dockGap: theme.space.lg,
  };
}
