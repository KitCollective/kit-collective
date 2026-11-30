import type { Theme } from "@/kit-theme/theme";

export function exampleRailStyle(theme: Theme) {
  return {
    // Takes the room the headline and the actions leave, up to the drawn length.
    container: { flex: 1, alignSelf: "stretch" as const },
    line: { height: theme.size.rail, backgroundColor: theme.color.rail },
    row: {
      flex: 1,
      flexDirection: "row" as const,
      maxHeight: theme.space.xxxl * 6,
      gap: theme.space.xxs,
      paddingHorizontal: theme.space.lg,
    },
    // A slice hangs from the rail: only its bottom corners are round.
    slice: {
      flex: 1,
      overflow: "hidden" as const,
      borderBottomLeftRadius: theme.radius.sm,
      borderBottomRightRadius: theme.radius.sm,
      backgroundColor: theme.color.fillSecondary,
    },
  };
}
