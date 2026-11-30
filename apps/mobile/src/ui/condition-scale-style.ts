import type { Theme } from "@/kit-theme/theme";

export type ConditionScaleSurface = "canvas" | "panel";

export function conditionScaleStyle(
  theme: Theme,
  { surface = "canvas" }: { surface?: ConditionScaleSurface } = {},
) {
  // On a grey panel the row is white and the chosen cell grey, so both still read.
  const onPanel = surface === "panel";
  const raised = theme.scheme === "dark" ? theme.color.fillTertiary : theme.color.surface;

  return {
    track: {
      flexDirection: "row" as const,
      padding: theme.space.xs,
      borderRadius: theme.radius.lg,
      backgroundColor: onPanel ? theme.color.surface : theme.color.fillSecondary,
    },
    cell: {
      flex: 1,
      minHeight: theme.size.button,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    /** The raised cell behind the chosen number; it follows the finger. */
    thumb: {
      position: "absolute" as const,
      top: theme.space.xs,
      bottom: theme.space.xs,
      left: theme.space.xs,
      borderRadius: theme.radius.md,
      backgroundColor: onPanel ? theme.color.fillTertiary : raised,
      ...theme.elevation.selected,
    },
    ends: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      paddingHorizontal: theme.space.xs,
      paddingTop: theme.space.sm,
    },
    chosenScale: theme.motion.reduced ? 1 : 1.15,
    /** Ten cells share one row, so the digits stop growing before they collide. */
    digitMaxScale: 1.4,
  };
}
