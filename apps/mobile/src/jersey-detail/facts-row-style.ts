import type { Theme } from "@/kit-theme/theme";

/** Free columns: no fill, border or radius. */
export function factsRowStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      justifyContent: "space-between" as const,
      alignItems: "flex-end" as const,
      gap: theme.space.lg,
      paddingHorizontal: theme.space.xl,
      paddingVertical: theme.space.xl,
    },
    column: {
      alignItems: "flex-start" as const,
      flexShrink: 1,
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      gap: theme.space.xxs,
    },
    markColumn: { alignItems: "center" as const, gap: theme.space.xs },
    /** Values of every kind stand on one line, as high as the large print. */
    value: { minHeight: theme.type.numberXl.lineHeight, justifyContent: "center" as const },
    action: {
      borderBottomWidth: theme.size.rail,
      borderBottomColor: theme.color.contentPrimary,
    },
  };
}
