import type { Theme } from "@/kit-theme/theme";

export function moveTargetStyle(theme: Theme, { canTake }: { canTake: boolean }) {
  return {
    card: {
      gap: theme.space.md,
      padding: theme.space.md,
      borderRadius: theme.radius.lg,
      // A dashed outline marks where the chosen photo can go; the words say it too.
      borderWidth: theme.space.xxs,
      borderStyle: canTake ? ("dashed" as const) : ("solid" as const),
      borderColor: canTake ? theme.color.contentPrimary : "transparent",
      backgroundColor: canTake ? theme.color.surface : theme.color.fillSecondary,
    },
    heading: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.hitTarget,
    },
    title: { flex: 1 },
    // "Flyt hertil" reads as a button, not as a caption.
    take: {
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.xs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillSecondary,
    },
    photos: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: theme.space.sm },
    empty: {
      minHeight: theme.size.rowTall,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderRadius: theme.radius.lg,
      borderWidth: theme.space.xxs,
      borderStyle: "dashed" as const,
      borderColor: canTake ? theme.color.contentPrimary : theme.color.rail,
    },
    emptyColor: canTake ? ("contentPrimary" as const) : ("contentSecondary" as const),
  };
}
