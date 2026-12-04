import type { Theme } from "@/kit-theme/theme";

/**
 * The stage of "Fra bunke til trøjer": the deck of photos Vision is reading, and the jersey on
 * its way from the deck to the list. Positions are in the stage's own points.
 */
export function sortingStageStyle(theme: Theme) {
  const deckWidth = theme.size.rowTall * 2.5;
  const deckHeight = deckWidth / theme.size.tileAspect;
  /** The deck shrinks to this once rows start landing. */
  const smallScale = 0.45;
  const cardWidth = theme.size.rowTall * 3 + theme.space.lg;
  /** Where rows start: under the small deck. */
  const listTop = deckHeight * smallScale + theme.space.xl;
  /** The middle of the first row, where a jersey lands. */
  const rowMiddle = listTop + (theme.size.rowTall + theme.space.md * 2) / 2;
  const photo = {
    position: "absolute" as const,
    width: deckWidth,
    aspectRatio: theme.size.tileAspect,
    borderRadius: theme.radius.md,
    borderWidth: theme.size.rail,
    borderColor: theme.color.surface,
    backgroundColor: theme.color.fillSecondary,
    overflow: "hidden" as const,
    ...theme.elevation.selected,
  };

  return {
    deckWidth,
    deckHeight,
    smallScale,
    cardWidth,
    listTop,
    rowMiddle,
    /** Holds the room the small deck takes above the list. */
    slot: { minHeight: listTop },
    overlay: {
      position: "absolute" as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    photo,
    image: { flex: 1, width: "100%" as const },
    card: {
      position: "absolute" as const,
      width: cardWidth,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.color.surface,
      overflow: "hidden" as const,
      ...theme.elevation.overlay,
    },
    cardPhoto: {
      width: "100%" as const,
      aspectRatio: 1,
      backgroundColor: theme.color.fillSecondary,
    },
    cardFoot: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.md,
    },
    cardText: { flex: 1, gap: theme.space.xxs },
    crestSlot: {
      width: theme.size.crest.md,
      aspectRatio: 1,
      borderRadius: theme.radius.pill,
      borderWidth: 1.5,
      borderStyle: "dashed" as const,
      borderColor: theme.color.contentDisabled,
    },
    /** Each photo in the deck lies a little askew, the same way every time. */
    jitter: (index: number) => ({
      x: ((index * 37) % 13) - 6,
      y: ((index * 53) % 11) - 5,
      rotate: ((index * 29) % 19) - 9,
    }),
  };
}
