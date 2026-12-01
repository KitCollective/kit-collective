import type { Theme } from "@/kit-theme/theme";

export function wishTileStyle(theme: Theme) {
  return {
    container: { flex: 1, gap: theme.space.xs },
    // The cell of a Jersey photo, with the outline where the photo would be.
    frame: {
      alignSelf: "stretch" as const,
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
      overflow: "hidden" as const,
    },
    // Grey is the Ønsker idea. `rail` is the nearest token to the drawn stroke.
    stroke: theme.color.rail,
  };
}
