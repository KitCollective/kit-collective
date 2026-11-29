import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "./text-style";

export function statusPillStyle(theme: Theme) {
  const textColor: TextColor = "onAttention";
  return {
    container: {
      alignSelf: "flex-start" as const,
      paddingHorizontal: theme.space.sm,
      paddingVertical: theme.space.xxs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.attention,
    },
    textColor,
  };
}
