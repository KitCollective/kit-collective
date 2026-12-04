import type { Theme } from "@/kit-theme/theme";

/** The chip and its close sit together at the left, so the close reads as the chip's own. */
export function profilePromptStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.xs,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
  };
}
