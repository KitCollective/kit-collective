import type { Theme } from "@/kit-theme/theme";

export function jerseyPageStyle(
  theme: Theme,
  { topInset, bottomInset }: { topInset: number; bottomInset: number },
) {
  return {
    content: { paddingBottom: bottomInset + theme.space.xl },
    chrome: {
      position: "absolute" as const,
      top: 0,
      left: 0,
      right: 0,
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      paddingHorizontal: theme.space.lg,
      paddingTop: topInset + theme.space.sm,
    },
    pinned: {
      position: "absolute" as const,
      top: 0,
      left: 0,
      right: 0,
      backgroundColor: theme.color.canvas,
      paddingTop: topInset,
    },
  };
}

/** The pinned header takes over once the photo's Back and More have left the screen. */
export function showsPinnedHeader({
  offset,
  screenWidth,
  photoAspect,
  topInset,
}: {
  offset: number;
  screenWidth: number;
  /** Width over height. */
  photoAspect: number;
  topInset: number;
}): boolean {
  return offset >= screenWidth / photoAspect - topInset;
}
