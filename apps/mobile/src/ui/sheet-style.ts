import type { Theme } from "@/kit-theme/theme";

export type SheetVariant = "form" | "confirm" | "door";

/**
 * How tall a sheet may be. At the usual sizes four fifths of the screen, as always; with large text
 * the screen less the safe areas, so the content scrolls instead of running off (Large text, rule 9).
 */
export function sheetMaxHeight({
  windowHeight,
  insets,
  largeText,
}: {
  windowHeight: number;
  insets: { top: number; bottom: number };
  largeText: boolean;
}): number {
  return largeText ? Math.max(0, windowHeight - insets.top - insets.bottom) : windowHeight * 0.8;
}

export function sheetStyle(
  theme: Theme,
  { variant, maxHeight }: { variant: SheetVariant; maxHeight?: number },
) {
  return {
    scrim: { backgroundColor: theme.color.scrim },
    stage: { flex: 1, justifyContent: "flex-end" as const },
    panel: {
      backgroundColor: theme.color.surface,
      borderTopLeftRadius: theme.radius.xl,
      borderTopRightRadius: theme.radius.xl,
      overflow: "hidden" as const,
      ...theme.elevation.overlay,
      ...(variant === "door"
        ? { flex: 1, marginTop: theme.space.xxxl }
        : { maxHeight: maxHeight ?? ("80%" as const) }),
    },
    grabberArea: { alignItems: "center" as const, paddingVertical: theme.space.md },
    grabber: {
      width: theme.size.grabber.width,
      height: theme.size.grabber.height,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.rail,
    },
    header: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.md,
    },
    body: {
      paddingHorizontal: theme.space.lg + theme.space.xs,
      gap: theme.space.md,
      flexShrink: 1,
    },
    /** The primary action and its companions, under the scroll area and never scrolled away. */
    dock: {
      paddingHorizontal: theme.space.lg + theme.space.xs,
      paddingTop: theme.space.md,
      gap: theme.space.md,
    },
  };
}
