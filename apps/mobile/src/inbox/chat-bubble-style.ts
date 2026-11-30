import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "@/ui/text-style";

const BUBBLE_MAX_WIDTH = 280;
const IMAGE_WIDTH = 200;

export function chatBubbleStyle(theme: Theme, { role }: { role: "incoming" | "outgoing" }) {
  const outgoing = role === "outgoing";
  const textColor: TextColor = outgoing ? "contentInverse" : "contentPrimary";

  return {
    row: {
      alignItems: outgoing ? ("flex-end" as const) : ("flex-start" as const),
      paddingHorizontal: theme.space.lg,
      gap: theme.space.xxs,
    },
    bubble: {
      maxWidth: BUBBLE_MAX_WIDTH,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.sm,
      gap: theme.space.sm,
      borderRadius: theme.radius.lg,
      backgroundColor: outgoing ? theme.color.fillPrimary : theme.color.fillSecondary,
    },
    image: {
      width: IMAGE_WIDTH,
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.md,
    },
    textColor,
  };
}
