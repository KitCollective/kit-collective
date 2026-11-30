import type { Theme } from "@/kit-theme/theme";

/** A hit or a Collector: 64 high, a leading slot, name over caption, a hairline under. */
export function searchRowStyle(theme: Theme) {
  const slot = theme.size.hitTarget;

  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.row + theme.space.sm,
      borderBottomColor: theme.color.borderSubtle,
    },
    leading: {
      width: slot,
      height: slot,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    box: {
      width: slot,
      height: slot,
      borderRadius: theme.radius.sm,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      overflow: "hidden" as const,
      backgroundColor: theme.color.fillSecondary,
    },
    text: { flex: 1 },
  };
}
