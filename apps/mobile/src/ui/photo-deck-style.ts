import type { Theme } from "@/kit-theme/theme";

/** Resting tilt of a card by its place in the photo order, so the deck looks laid by hand. */
const TILTS = [-1, 6, -8, 3, -5] as const;

/** The deck of ready photos on "Gør fotos klar" (board Bulk 1½). */
export function photoDeckStyle(theme: Theme) {
  const width = theme.size.rowTall * 2;
  const { reduced, deck } = theme.motion;
  return {
    deck: {
      width: width + theme.space.xxl,
      aspectRatio: theme.size.tileAspect,
      alignSelf: "center" as const,
    },
    card: {
      position: "absolute" as const,
      top: 0,
      left: theme.space.lg,
      width,
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.md,
      borderWidth: theme.size.rail,
      borderColor: theme.color.surface,
      backgroundColor: theme.color.fillSecondary,
      ...theme.elevation.selected,
    },
    image: { flex: 1, width: "100%" as const, borderRadius: theme.radius.sm },
    /** Degrees a card rests at; reduce motion lays every card straight. */
    tilt: (position: number) => (reduced ? 0 : (TILTS[position % TILTS.length] ?? 0)),
    /** A card lands from the side it leans to, tilted up to `deck.tiltDegrees` further. */
    lands: (tilt: number) =>
      reduced
        ? null
        : {
            from: {
              opacity: 0,
              transform: [
                { translateY: -theme.space.xl },
                { rotate: `${tilt >= 0 ? deck.tiltDegrees : -deck.tiltDegrees}deg` },
              ],
            },
            duration: deck.duration,
          },
  };
}
