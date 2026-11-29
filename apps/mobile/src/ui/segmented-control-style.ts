import type { Theme } from "@/kit-theme/theme";

export type SegmentKind = "text" | "number";

export function segmentedControlStyle(theme: Theme, { kind }: { kind: SegmentKind }) {
  return {
    track: {
      flexDirection: "row" as const,
      padding: theme.space.xxs,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.fillSecondary,
    },
    cell: {
      minHeight: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: theme.space.lg,
      borderRadius: theme.radius.sm,
    },
    selected: {
      backgroundColor: theme.scheme === "dark" ? theme.color.fillTertiary : theme.color.surface,
      ...theme.elevation.selected,
    },
    labelVariant: kind === "number" ? ("seasonSm" as const) : ("headingSm" as const),
  };
}
