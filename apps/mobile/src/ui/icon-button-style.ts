import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "./text-style";

export type IconButtonVariant = "plain" | "soft" | "filled" | "onPhoto";

export function iconButtonStyle(theme: Theme, { variant }: { variant: IconButtonVariant }) {
  const look: Record<IconButtonVariant, { fill: string; icon: TextColor }> = {
    plain: { fill: "transparent", icon: "contentPrimary" },
    // Close and back: the same round button on every screen.
    soft: { fill: theme.color.fillSecondary, icon: "contentPrimary" },
    filled: { fill: theme.color.fillPrimary, icon: "contentInverse" },
    onPhoto: { fill: theme.color.surface, icon: "contentPrimary" },
  };

  return {
    container: {
      width: theme.size.hitTarget,
      height: theme.size.hitTarget,
      borderRadius: theme.radius.pill,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: look[variant].fill,
    },
    iconColor: look[variant].icon,
  };
}
