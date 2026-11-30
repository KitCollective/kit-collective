import type { Theme } from "@/kit-theme/theme";

export type SheetVariant = "form" | "confirm" | "door";

export function sheetStyle(theme: Theme, { variant }: { variant: SheetVariant }) {
  return {
    scrim: { backgroundColor: theme.color.scrim },
    stage: { flex: 1, justifyContent: "flex-end" as const },
    panel: {
      backgroundColor: theme.color.surface,
      borderTopLeftRadius: theme.radius.xl,
      borderTopRightRadius: theme.radius.xl,
      overflow: "hidden" as const,
      ...theme.elevation.overlay,
      ...(variant === "door"
        ? { flex: 1, marginTop: theme.space.xxxl }
        : { maxHeight: "80%" as const }),
    },
    grabberArea: { alignItems: "center" as const, paddingVertical: theme.space.md },
    grabber: {
      width: theme.size.grabber.width,
      height: theme.size.grabber.height,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.rail,
    },
    header: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.md,
    },
    body: {
      paddingHorizontal: theme.space.lg + theme.space.xs,
      gap: theme.space.md,
      flexShrink: 1,
    },
  };
}
