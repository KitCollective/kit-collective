import type { ParkedRowModel } from "@/capture/captureOverview";
import type { Theme } from "@/kit-theme/theme";
import { copy } from "@/locales";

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
    /** "N mangler · gør dem færdige ›" under the side chips: text only, no card. */
    line: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.xs,
      minHeight: theme.size.hitTarget,
    },
    lineText: { flexShrink: 1 },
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

/**
 * Jerseys ready to hang up lead the line, "N klar til at hænge op · M mangler" (Revision
 * 2026-12-04 · upload først, løbende trøjer). N is what "Hæng N trøjer op" would hang now
 * (`readyToHang`). The push "Hæng N op" counts the stacks the server has read, which it cannot
 * know are savable (size and condition live on the phone), so the two can differ.
 * After a hang-up, unfinished jerseys read as one line (Samling 2.1, A "After a hang-up") in
 * place of the parked card. A session with only loose photos keeps the card.
 */
export function unfinishedLine(row: ParkedRowModel): { text: string; label: string } | null {
  if (row.missingCount === 0) {
    return null;
  }
  const text = copy.collection.afterHangUp;
  if (row.readyCount > 0) {
    const rest = row.missingCount - row.readyCount;
    return {
      text: [text.ready(row.readyCount), rest > 0 ? text.missing(rest) : null]
        .filter(Boolean)
        .join(" · "),
      label: [text.readyLabel(row.readyCount), rest > 0 ? text.missingLabel(rest) : null]
        .filter(Boolean)
        .join(". "),
    };
  }
  return { text: text.unfinished(row.missingCount), label: text.unfinishedLabel(row.missingCount) };
}
