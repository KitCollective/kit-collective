import type { Theme } from "@/kit-theme/theme";

export type TabLayout = { x: number; width: number };

export function textTabsStyle(theme: Theme) {
  return {
    row: { flexDirection: "row" as const, paddingHorizontal: theme.space.lg, gap: theme.space.xl },
    tab: {
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      justifyContent: "center" as const,
    },
    underline: {
      position: "absolute" as const,
      left: 0,
      bottom: 0,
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
