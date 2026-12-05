import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "@/ui/text-style";

/** The field grows with the text up to here, then scrolls; at the usual text size. */
const FIELD_MAX_HEIGHT = 120;

export function composerFieldBorder(theme: Theme, focused: boolean) {
  return focused
    ? { borderColor: theme.color.contentPrimary, borderWidth: 2 }
    : { borderColor: theme.color.borderSubtle, borderWidth: 1 };
}

export function messageComposerStyle(
  theme: Theme,
  { focused, canSend, fontScale = 1 }: { focused: boolean; canSend: boolean; fontScale?: number },
) {
  const sendIconColor: TextColor = canSend ? "contentInverse" : "contentDisabled";

  return {
    container: {
      borderTopWidth: 1,
      borderTopColor: theme.color.borderSubtle,
      backgroundColor: theme.color.canvas,
      paddingHorizontal: theme.space.md,
      paddingTop: theme.space.sm,
      gap: theme.space.sm,
    },
    // Under the field: the home indicator, and never less than this.
    minBottom: theme.space.lg,
    row: { flexDirection: "row" as const, alignItems: "flex-end" as const, gap: theme.space.sm },
    input: {
      flex: 1,
      minHeight: theme.size.hitTarget,
      // The ceiling holds as many lines at AX3 as at the usual size, so the placeholder
      // wraps whole instead of ending in "…" (Large text, rule 2).
      maxHeight: FIELD_MAX_HEIGHT * Math.max(1, fontScale),
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.md,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.color.fillSecondary,
      color: theme.color.contentPrimary,
      fontFamily: theme.type.body.fontFamily,
      fontSize: theme.type.body.fontSize,
      ...composerFieldBorder(theme, focused),
    },
    placeholderColor: theme.color.contentSecondary,
    send: {
      width: theme.size.hitTarget,
      height: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderRadius: theme.radius.pill,
      backgroundColor: canSend ? theme.color.fillPrimary : theme.color.fillSecondary,
    },
    sendIconColor,
    replyRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.sm },
    replyText: { flex: 1 },
    reference: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
    },
    referenceSummary: {
      flex: 1,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
    },
    referenceThumb: {
      width: theme.size.avatar.sm,
      borderRadius: theme.radius.sm,
      overflow: "hidden" as const,
    },
    referenceText: { flex: 1 },
  };
}
