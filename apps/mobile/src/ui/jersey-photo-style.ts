import type { Theme } from "@/kit-theme/theme";

export type JerseyPhotoVariant = "tile" | "hero" | "thumb" | "strip";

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
