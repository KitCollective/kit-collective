import type { Theme } from "@/kit-theme/theme";

export function emptyStateStyle(theme: Theme) {
  return {
    container: {
      alignItems: "flex-start" as const,
      alignSelf: "stretch" as const,
      gap: theme.space.xl,
    },
    rail: {
      alignSelf: "stretch" as const,
      height: theme.size.rail,
      backgroundColor: theme.color.rail,
    },
    copy: { alignSelf: "stretch" as const, paddingHorizontal: theme.space.lg, gap: theme.space.sm },
    actions: {
      alignSelf: "stretch" as const,
      paddingHorizontal: theme.space.lg,
      gap: theme.space.sm,
    },
    hangerColor: theme.color.contentDisabled,
  };
}
