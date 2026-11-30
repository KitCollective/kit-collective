import type { Theme } from "@/kit-theme/theme";

/** A type or size choice. Selection is an ink outline: the one dark fill is Gem ønske. */
export function wishChoiceStyle(
  theme: Theme,
  { selected, grow }: { selected: boolean; grow: boolean },
) {
  return {
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: theme.space.sm },
    // `grow` shares the line between the choices, as the sizes do.
    slot: grow ? { flexGrow: 1 } : {},
    cell: {
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: grow ? theme.space.sm : theme.space.lg,
      borderRadius: theme.radius.lg,
      borderWidth: theme.space.xxs,
      borderColor: selected ? theme.color.contentPrimary : "transparent",
      backgroundColor: selected ? theme.color.canvas : theme.color.fillSecondary,
    },
  };
}
