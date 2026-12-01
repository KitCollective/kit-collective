import type { Theme } from "@/kit-theme/theme";

/**
 * Paper "Egen trøje · Synlighed i tre trin" draws 18 above, 16 at the sides, 6 below and 10
 * between the control and its line; these are the nearest steps on the space scale.
 */
export function visibilityControlStyle(theme: Theme) {
  return {
    container: {
      paddingTop: theme.space.lg,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
      gap: theme.space.sm,
    },
  };
}
