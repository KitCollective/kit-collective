import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "./text-style";

export function attentionBarStyle(theme: Theme) {
  const textColor: TextColor = "onAttention";
  return {
    // A minimum height: the message wraps and the bar grows with Dynamic Type.
    container: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.hitTarget,
      paddingLeft: theme.space.md,
      paddingRight: theme.space.xs,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.attention,
    },
    message: { flex: 1 },
    textColor,
  };
}
