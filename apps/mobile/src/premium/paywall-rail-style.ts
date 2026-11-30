import type { Theme } from "@/kit-theme/theme";

const LANDING_MS = 650;

function frame(opacity: number, translateY: number, degrees: number) {
  return { opacity, transform: [{ translateY }, { rotate: `${degrees}deg` }] as const };
}

export function paywallRailStyle(theme: Theme) {
  const { drop, swingDegrees } = theme.motion.distance;

  return {
    // Edge to edge: the rail runs out of the sheet's own side padding.
    art: {
      marginHorizontal: -(theme.space.lg + theme.space.xs),
      paddingBottom: theme.space.sm,
    },
    rail: { height: theme.size.rail, backgroundColor: theme.color.rail },
    height: theme.space.xxxl * 3,
    hangerColor: theme.color.contentDisabled,
    jerseyColor: theme.color.fillPrimary,
    // Laid over the empty hangers, swinging from the rail it hangs on.
    jersey: {
      position: "absolute" as const,
      top: theme.size.rail,
      left: 0,
      right: 0,
      transformOrigin: "top",
    },
    // Plays once, when the sheet has risen. With reduce motion the distances are 0: a fade.
    landing: {
      animationName: {
        "0%": frame(0, 0 - drop, 0),
        "45%": frame(1, 0, swingDegrees),
        "70%": frame(1, 0, -swingDegrees / 2),
        "100%": frame(1, 0, 0),
      },
      animationDuration: LANDING_MS,
      animationDelay: theme.motion.spring.sheet.duration,
      animationFillMode: "both" as const,
    },
  };
}
