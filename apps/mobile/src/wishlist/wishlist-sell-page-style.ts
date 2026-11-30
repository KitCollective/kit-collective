import type { Theme } from "@/kit-theme/theme";

export function wishlistSellPageStyle(theme: Theme) {
  return {
    body: { flex: 1 },
    pitch: {
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.xl - theme.space.xs,
      gap: theme.space.sm,
    },
    // The example sits on a quiet band, edge to edge, so it reads as a picture of the feature.
    example: {
      gap: theme.space.md,
      padding: theme.space.lg,
      backgroundColor: theme.color.fillSecondary,
    },
    head: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.md },
    headText: { flex: 1, gap: theme.space.xxs },
    photos: { flexDirection: "row" as const, gap: theme.space.md },
    photo: { flex: 1, gap: theme.space.xs },
    // An empty photo frame: the band is the same grey as the frame's own fill.
    frame: { borderRadius: theme.radius.lg, backgroundColor: theme.color.fillTertiary },
    pill: { position: "absolute" as const, top: theme.space.sm, left: theme.space.sm },
    dock: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.sm, gap: theme.space.sm },
    // Holds the price line's place, so the button does not move when the store answers.
    caption: {
      minHeight: theme.type.caption.lineHeight,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    captionSkeleton: { width: "40%" as const },
    frameAspect: theme.size.tileAspect,
  };
}
