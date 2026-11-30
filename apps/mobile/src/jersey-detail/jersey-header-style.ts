import type { Theme } from "@/kit-theme/theme";

/** The targets carry the vertical padding, so each is a full hit target without extra rows. */
export function jerseyHeaderStyle(theme: Theme) {
  return {
    container: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      columnGap: theme.space.md,
      paddingHorizontal: theme.space.lg,
    },
    text: { flexGrow: 1, flexShrink: 1 },
    name: {
      minHeight: theme.size.hitTarget,
      justifyContent: "flex-end" as const,
      paddingTop: theme.space.lg,
    },
    details: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      columnGap: theme.space.xs,
    },
    detail: {
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      paddingBottom: theme.space.md,
    },
    season: {
      minHeight: theme.size.hitTarget,
      justifyContent: "center" as const,
      flexShrink: 1,
    },
  };
}
