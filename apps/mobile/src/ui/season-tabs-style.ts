import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "./text-style";

export function seasonTabsStyle(theme: Theme) {
  return {
    /** The hairline sits under the whole row, not under the part that scrolls. */
    frame: { borderBottomWidth: 1, borderBottomColor: theme.color.borderSubtle },
    // Only as tall as its labels, which grow with Dynamic Type.
    scroll: { flexGrow: 0 },
    row: {
      flexDirection: "row" as const,
      flexWrap: "nowrap" as const,
      paddingHorizontal: theme.space.lg,
      gap: theme.space.xl,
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

/**
 * One season. Its label is one unbroken line at its full width: it does not wrap, shrink or
 * truncate, so the row scrolls instead.
 */
export function seasonItemStyle(theme: Theme, { selected }: { selected: boolean }) {
  const color: TextColor = selected ? "contentPrimary" : "contentSecondary";

  return {
    item: {
      flexShrink: 0,
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      justifyContent: "center" as const,
      paddingVertical: theme.space.sm,
    },
    text: { variant: "seasonMd" as const, color, quiet: !selected, numberOfLines: 1 },
  };
}
