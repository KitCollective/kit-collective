import type { Theme } from "@/kit-theme/theme";
import { progressBarStyle } from "@/ui/progress-bar-style";

export function stageHeaderStyle(theme: Theme) {
  const bar = progressBarStyle(theme);
  return {
    backSlot: {
      minWidth: theme.size.hitTarget,
      minHeight: theme.size.hitTarget,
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
