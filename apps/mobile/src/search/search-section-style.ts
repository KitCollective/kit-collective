import type { Theme } from "@/kit-theme/theme";

export function searchSectionStyle(theme: Theme) {
  return {
    section: { gap: theme.space.md },
    heading: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      // With large text the action goes under the title instead of cutting it.
      flexWrap: "wrap" as const,
      justifyContent: "space-between" as const,
      paddingHorizontal: theme.space.lg,
      // As tall as its Se alle, so headings with and without one sit alike.
      minHeight: theme.size.hitTarget,
    },
    title: { flexDirection: "row" as const, flexShrink: 1, gap: theme.space.xs },
    body: { paddingBottom: theme.space.xxl, gap: theme.space.lg },
    notice: {
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.xl,
      gap: theme.space.sm,
    },
    /** The pill keeps its own width under the line. */
    noticeAction: { alignItems: "flex-start" as const, paddingTop: theme.space.sm },
    rows: { paddingHorizontal: theme.space.lg },
    loadingLine: { paddingHorizontal: theme.space.lg, width: "40%" as const },
  };
}
