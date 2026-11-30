import type { Theme } from "@/kit-theme/theme";

/** A found wish: the photo edge to edge, then who has it and the one action. */
export function wishMatchStyle(theme: Theme) {
  return {
    container: { alignSelf: "stretch" as const, paddingBottom: theme.space.lg },
    photo: { alignSelf: "stretch" as const },
    pill: { position: "absolute" as const, top: theme.space.sm, left: theme.space.sm },
    info: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.md,
    },
    text: { flex: 1, gap: theme.space.xxs },
    action: { paddingHorizontal: theme.space.lg },
    others: {
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.md,
    },
    other: { width: theme.size.avatar.lg + theme.space.xl, gap: theme.space.xs },
  };
}
