import type { Theme } from "@/kit-theme/theme";

/** The summary line under "Samling": the header's inset, a small gap before the tool row. */
export function collectionHeaderStyle(theme: Theme) {
  return {
    summary: {
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
  };
}
