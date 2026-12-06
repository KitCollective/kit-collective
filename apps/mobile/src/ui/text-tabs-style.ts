import type { Theme } from "@/kit-theme/theme";

/** A tab's measured frame in the row; `y` and `height` once the row can wrap. */
export type TabLayout = { x: number; width: number; y?: number; height?: number };

export function textTabsStyle(theme: Theme) {
  return {
    // At large text the tabs no longer fit one line: they wrap onto the next (Large text, rule 6).
    row: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      paddingHorizontal: theme.space.lg,
      columnGap: theme.space.xl,
      rowGap: 0,
    },
    tab: {
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      justifyContent: "center" as const,
    },
    underline: {
      position: "absolute" as const,
      left: 0,
      top: 0,
      height: theme.size.rail,
      backgroundColor: theme.color.contentPrimary,
    },
    duration: theme.motion.reduced ? 0 : theme.motion.duration.base,
  };
}

/** Where the underline belongs, or nothing before the tab has been measured. */
export function underlineFor(layouts: Record<string, TabLayout>, active: string): TabLayout | null {
  return layouts[active] ?? null;
}

/** How far down the row the underline sits: the foot of the active tab, on whichever line it is. */
export function underlineTop(layout: TabLayout, rail: number): number | null {
  if (layout.y === undefined || layout.height === undefined) {
    return null;
  }
  return layout.y + layout.height - rail;
}
