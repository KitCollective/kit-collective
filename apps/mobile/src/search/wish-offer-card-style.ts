import type { Theme } from "@/kit-theme/theme";

export function wishOfferCardStyle(theme: Theme) {
  return {
    card: {
      marginHorizontal: theme.space.lg,
      padding: theme.space.lg,
      gap: theme.space.md,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
    },
    copy: { gap: theme.space.xxs },
  };
}
