import type { Theme } from "@/kit-theme/theme";
import { progressBarStyle } from "@/ui/progress-bar-style";

export function stageHeaderStyle(theme: Theme) {
  const bar = progressBarStyle(theme);
  return {
    backSlot: {
      minWidth: theme.size.hitTarget,
      minHeight: theme.size.hitTarget,
      // "Gå ud – vi giver besked" wraps at large text rather than push the bar off the row.
      flexShrink: 1,
    },
    track: {
      ...bar.track,
      flex: 1,
    },
    fill: {
      ...bar.fill,
      width: "100%" as const,
    },
  };
}
