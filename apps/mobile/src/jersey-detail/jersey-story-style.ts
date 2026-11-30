import type { Theme } from "@/kit-theme/theme";

export function jerseyStoryStyle(theme: Theme) {
  return {
    quote: {
      minHeight: theme.size.hitTarget,
      justifyContent: "center" as const,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
    },
  };
}

/** The close-up runs edge to edge, as high as the photo ratio is wide. */
export function signatureCloseUpStyle(theme: Theme, { screenWidth }: { screenWidth: number }) {
  return {
    frame: {
      width: screenWidth,
      height: screenWidth * theme.size.tileAspect,
      backgroundColor: theme.color.fillSecondary,
      overflow: "hidden" as const,
    },
    caption: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.sm },
  };
}
