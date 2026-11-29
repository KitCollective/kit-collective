import type { Theme } from "@/kit-theme/theme";

/** Two photos fill the width, edge to edge; more are reached by swiping. */
export function photoStripStyle(theme: Theme, { screenWidth }: { screenWidth: number }) {
  const gap = theme.space.xxs;

  return {
    content: { gap },
    item: { width: (screenWidth - gap) / 2 },
  };
}
