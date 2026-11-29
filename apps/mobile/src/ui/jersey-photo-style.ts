import type { Theme } from "@/kit-theme/theme";

export type JerseyPhotoVariant = "tile" | "hero" | "thumb" | "strip";

/**
 * A bundled picture carries its own width and height, which beat absolute edges and show only
 * its top corner. Naming both sizes makes the frame decide.
 */
export const jerseyPhotoImageStyle = {
  position: "absolute" as const,
  top: 0,
  left: 0,
  width: "100%" as const,
  height: "100%" as const,
};

export function jerseyPhotoStyle(theme: Theme, { variant }: { variant: JerseyPhotoVariant }) {
  const radius: Record<JerseyPhotoVariant, number> = {
    tile: theme.radius.lg,
    hero: 0,
    thumb: theme.radius.sm,
    strip: 0,
  };

  return {
    aspectRatio: theme.size.tileAspect,
    borderRadius: radius[variant],
    backgroundColor: theme.color.fillSecondary,
    overflow: "hidden" as const,
    ...(variant === "thumb" ? { width: theme.size.avatar.md } : { alignSelf: "stretch" as const }),
  };
}
