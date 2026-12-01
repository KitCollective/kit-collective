import type { Theme } from "@/kit-theme/theme";

/** One jersey's drop and swing. With seven staggers after it, the scene ends under 700 ms. */
const SWING_MS = 360;
/** The share of a jersey's motion in which it falls into place. */
const LANDS_AT = 0.45;

function frame(opacity: number, translateY: number, degrees: number) {
  return { opacity, transform: [{ translateY }, { rotate: `${degrees}deg` }] as const };
}

export function hungUpSceneStyle(theme: Theme, count: number) {
  const { drop, swingDegrees, stagger } = theme.motion.distance;

  return {
    // Takes the room the heading and the actions leave, up to the drawn length.
    container: { flex: 1, alignSelf: "stretch" as const },
    line: { height: theme.size.rail, backgroundColor: theme.color.rail },
    row: {
      flex: 1,
      flexDirection: "row" as const,
      justifyContent: "center" as const,
      maxHeight: theme.space.xxxl * 6,
      gap: theme.space.xxs,
      paddingHorizontal: theme.space.lg,
    },
    // Few jerseys keep the width of a full rail's slice. Each swings from the rail.
    slice: {
      flex: 1,
      maxWidth: theme.space.xxxl,
      overflow: "hidden" as const,
      borderBottomLeftRadius: theme.radius.sm,
      borderBottomRightRadius: theme.radius.sm,
      backgroundColor: theme.color.fillSecondary,
      transformOrigin: "top",
      // Nothing shows before the animation starts; it holds the jersey in view afterwards.
      opacity: 0,
    },
    // With reduce motion the distances and the stagger are 0: a fade.
    landing: (index: number) => ({
      animationName: {
        "0%": frame(0, 0 - drop, 0),
        "45%": frame(1, 0, swingDegrees),
        "70%": frame(1, 0, -swingDegrees / 2),
        "100%": frame(1, 0, 0),
      },
      animationDuration: SWING_MS,
      animationDelay: stagger * index,
      animationFillMode: "both" as const,
    }),
    /** When the first jersey is in place, and when the last one hangs still. */
    landedAfter: SWING_MS * LANDS_AT,
    doneAfter: SWING_MS + stagger * Math.max(0, count - 1),
  };
}
