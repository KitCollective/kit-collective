import type { Theme } from "@/kit-theme/theme";

export function splashLoadingStyle(theme: Theme) {
  return {
    screen: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: theme.color.canvas,
    },
    spinner: theme.color.contentPrimary,
  };
}
