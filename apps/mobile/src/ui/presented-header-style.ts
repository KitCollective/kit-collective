import type { Theme } from "@/kit-theme/theme";

export function presentedHeaderStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
    },
    /** Takes the room between the button and the action, so a long title shrinks, never them. */
    title: { flex: 1, minWidth: 0 },
    /** Holds the action's right edge when there is no title to push it there. */
    spacer: { flex: 1 },
  };
}
