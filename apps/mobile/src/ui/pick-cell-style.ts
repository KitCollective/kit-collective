import type { Theme } from "@/kit-theme/theme";

export function pickCellStyle(theme: Theme, { picked }: { picked: boolean }) {
  const mark = theme.space.xl;

  return {
    cell: {
      flex: 1,
      // Four to a row; a last row with fewer photos keeps the same width.
      maxWidth: "25%" as const,
      aspectRatio: theme.size.tileAspect,
      backgroundColor: theme.color.fillSecondary,
    },
    image: { width: "100%" as const, height: "100%" as const },
    /** A white disc with a tick when chosen; an empty ring when not. */
    mark: {
      position: "absolute" as const,
      top: theme.space.sm,
      right: theme.space.sm,
      width: mark,
      height: mark,
      borderRadius: theme.radius.pill,
      borderWidth: theme.space.xxs,
      borderColor: picked ? theme.color.contentPrimary : theme.color.surface,
      backgroundColor: picked ? theme.color.surface : "transparent",
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
  };
}
