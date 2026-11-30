import type { Theme } from "@/kit-theme/theme";

export function bulkTileStyle(theme: Theme, { asking }: { asking: boolean }) {
  return {
    container: { gap: theme.space.xs },
    frame: {
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.lg,
      overflow: "hidden" as const,
      backgroundColor: theme.color.fillSecondary,
      // The outline says the same as the pill, for who cannot tell its colour.
      borderWidth: theme.space.xxs,
      borderColor: asking ? theme.color.contentPrimary : "transparent",
    },
    pill: { position: "absolute" as const, left: theme.space.xs, bottom: theme.space.xs },
    caption: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.xs },
    text: { flex: 1 },
  };
}
