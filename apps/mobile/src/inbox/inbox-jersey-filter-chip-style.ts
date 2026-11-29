import type { Theme } from "@/kit-theme/theme";

export function inboxJerseyFilterChipStyle(theme: Theme) {
  return {
    wrapper: {
      flexDirection: "row" as const,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    // A quiet fill: a selection is never the dark one.
    chip: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.hitTarget,
      paddingLeft: theme.space.lg,
      paddingRight: theme.space.md,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    label: { flexShrink: 1 },
  };
}
