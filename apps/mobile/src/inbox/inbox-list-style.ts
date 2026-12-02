import type { Theme } from "@/kit-theme/theme";

/** The list beside an open thread (width 1024 and up). */
const LIST_COLUMN_WIDTH = 360;

/** What the board draws while Indbakke is on its way. */
export const INBOX_LOADING_SECTIONS = [
  { key: "waiting", rows: ["bid", "bid"] },
  { key: "conversations", rows: ["person", "person"] },
] as const;

export function inboxListStyle(theme: Theme) {
  return {
    heading: {
      flexDirection: "row" as const,
      alignItems: "baseline" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.lg,
      paddingBottom: theme.space.xs,
      backgroundColor: theme.color.canvas,
    },
    headingTitle: { flexShrink: 1 },
    // The empty Indbakke sits a third down the screen, and scrolls when the text is large.
    empty: { flexGrow: 1, justifyContent: "center" as const },
    notice: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.xl, gap: theme.space.sm },
    columns: { flex: 1, flexDirection: "row" as const, backgroundColor: theme.color.canvas },
    listColumn: {
      width: LIST_COLUMN_WIDTH,
      borderRightWidth: 1,
      borderRightColor: theme.color.borderSubtle,
    },
    detailColumn: { flex: 1 },
    loading: {
      heading: {
        paddingHorizontal: theme.space.lg,
        paddingTop: theme.space.lg,
        paddingBottom: theme.space.sm,
      },
      headingLine: { width: "40%" as const },
      row: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: theme.space.md,
        marginHorizontal: theme.space.lg,
        paddingVertical: theme.space.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.color.borderSubtle,
      },
      thumb: { width: theme.size.avatar.md },
      // A photo-shaped placeholder cut to the Avatar's circle.
      circle: {
        width: theme.size.avatar.md,
        height: theme.size.avatar.md,
        borderRadius: theme.radius.pill,
        overflow: "hidden" as const,
      },
      lines: { flex: 1, gap: theme.space.sm },
      shortLine: { width: "40%" as const },
      longLine: { width: "70%" as const },
      amount: { width: theme.size.avatar.md },
    },
  };
}
