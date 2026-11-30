import type { Theme } from "@/kit-theme/theme";

export function wishSheetsStyle(theme: Theme) {
  return {
    // The rows bring their own inset; the Sheet's is taken back around them.
    rows: { marginHorizontal: -theme.space.lg, paddingBottom: theme.space.lg },
    confirm: { gap: theme.space.xs, paddingBottom: theme.space.sm },
  };
}
