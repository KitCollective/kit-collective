import type { Theme } from "@/kit-theme/theme";

export type FilterLayout = { x: number; width: number };

/** The one quick filter of Samling (docs/design-system.md, Revision 2026-11-28 → CrestFilterBar). */
export function crestFilterBarStyle(theme: Theme) {
  return {
    bar: { flexDirection: "row" as const, alignItems: "flex-start" as const },
    /** Stays put while the crests scroll. */
    control: { paddingLeft: theme.space.sm },
    content: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      gap: theme.space.xl,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.md,
    },
    item: {
      minWidth: theme.size.hitTarget,
      minHeight: theme.size.hitTarget,
      alignItems: "center" as const,
      gap: theme.space.sm,
    },
    face: { minHeight: theme.size.crest.lg, justifyContent: "center" as const },
    /** Room under each filter for the underline. */
    underlineSlot: { height: theme.size.rail },
    underline: {
      position: "absolute" as const,
      left: 0,
      bottom: theme.space.md,
      width: theme.space.xl,
      height: theme.size.rail,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.contentPrimary,
    },
    duration: theme.motion.reduced ? 0 : theme.motion.duration.base,
  };
}

/** Where the underline starts, or nothing before the chosen filter has been measured. */
export function underlineOffset(
  layouts: Record<string, FilterLayout>,
  active: string,
  width: number,
): number | null {
  const layout = layouts[active];
  return layout ? layout.x + (layout.width - width) / 2 : null;
}
