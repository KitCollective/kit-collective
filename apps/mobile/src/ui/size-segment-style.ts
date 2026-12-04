import type { Theme } from "@/kit-theme/theme";

/**
 * The size choices: the same choice chip as Type on Ønsker, so a size sits beside a type as one
 * family. Selection is an ink outline (the one dark fill on a form is its primary button). The
 * row wraps, so at large text a size moves to the next line instead of breaking inside its word.
 */
export function sizeSegmentStyle(theme: Theme, { selected }: { selected: boolean }) {
  return {
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: theme.space.sm },
    cell: {
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      // Tighter than Type: short sizes become even 44pt keys and all seven share one line.
      paddingHorizontal: theme.space.sm,
      borderRadius: theme.radius.lg,
      borderWidth: theme.space.xxs,
      borderColor: selected ? theme.color.contentPrimary : "transparent",
      backgroundColor: selected ? theme.color.canvas : theme.color.fillSecondary,
    },
  };
}
