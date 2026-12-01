import type { Theme } from "@/kit-theme/theme";

/** `CrestRow`: the crests spread over the width. It wraps rather than clips with large text. */
export function crestRowStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.xs,
    },
    place: {
      minWidth: theme.size.hitTarget,
      minHeight: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
  };
}
