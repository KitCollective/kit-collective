import type { ParkedRowModel } from "@/capture/captureOverview";
import type { Theme } from "@/kit-theme/theme";

/** The parked capture on Samling (Paper page 20: "Samling · Kladde · fortsæt"). */
export function draftResumeRowStyle(theme: Theme) {
  const thumbWidth = theme.size.crest.lg;

  return {
    outer: { paddingHorizontal: theme.space.lg, paddingBottom: theme.space.sm },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.rowTall,
      padding: theme.space.md,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
    },
    /** Takes back the first thumb's overlap, so the stack starts at the row's padding. */
    thumbs: { flexDirection: "row" as const, paddingLeft: thumbWidth - theme.space.md },
    thumb: {
      width: thumbWidth,
      aspectRatio: theme.size.tileAspect,
      marginLeft: theme.space.md - thumbWidth,
      borderRadius: theme.radius.sm,
      borderWidth: theme.space.xxs,
      borderColor: theme.color.fillSecondary,
      backgroundColor: theme.color.borderSubtle,
    },
    copy: { flex: 1, gap: theme.space.xxs },
    pill: {
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.surface,
    },
  };
}

export function draftResumeTarget(row: ParkedRowModel) {
  return { pathname: "/(capture)/overview" as const, params: { sessionId: row.sessionId } };
}

export function draftResumeLabel(row: ParkedRowModel): string {
  return [row.title, row.caption, row.pill].filter(Boolean).join(". ");
}
