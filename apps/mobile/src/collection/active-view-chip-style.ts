import type { Theme } from "@/kit-theme/theme";

/** The view chosen in Vis og sortér, shown as one chip that takes it off again. */
export function activeViewChipStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    target: { minHeight: theme.size.hitTarget, justifyContent: "center" as const },
    chip: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.sm,
      borderWidth: 1,
      borderColor: theme.color.contentPrimary,
      borderRadius: theme.radius.pill,
    },
  };
}
