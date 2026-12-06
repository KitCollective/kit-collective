import type { Theme } from "@/kit-theme/theme";

const SYSTEM_LINE_MAX_WIDTH = 300;

/** The thread's own layout: header, column, the lines between the cards and bubbles. */
export function conversationViewStyle(theme: Theme) {
  return {
    container: { flex: 1, backgroundColor: theme.color.canvas },
    centered: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      gap: theme.space.md,
      paddingHorizontal: theme.space.xl,
      backgroundColor: theme.color.canvas,
    },
    spinnerColor: theme.color.contentPrimary,
    header: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.xs,
      paddingBottom: theme.space.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    headerTop: theme.space.sm,
    /** The header's row before the thread is there: back alone, where the header puts it. */
    statusHeader: {
      flexDirection: "row" as const,
      paddingHorizontal: theme.space.xs,
      paddingBottom: theme.space.sm,
    },
    headerHandle: { flex: 1 },
    column: { paddingVertical: theme.space.lg, gap: theme.space.md },
    date: { paddingTop: theme.space.xs },
    card: { paddingHorizontal: theme.space.lg },
    systemLine: {
      alignSelf: "center" as const,
      maxWidth: SYSTEM_LINE_MAX_WIDTH,
      paddingHorizontal: theme.space.lg,
    },
    bubbleReference: {
      maxWidth: SYSTEM_LINE_MAX_WIDTH,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    referenceIncoming: { alignSelf: "flex-start" as const },
    referenceOutgoing: { alignSelf: "flex-end" as const },
    // The failure sits right above the field that holds the unsent text.
    error: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm },
    start: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.xl,
    },
  };
}
