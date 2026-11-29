import type { Theme } from "@/kit-theme/theme";
import type { IconName } from "./icon";
import type { TextColor } from "./text-style";

export type BannerVariant = "neutral" | "error" | "offline";

export function bannerStyle(theme: Theme, { variant }: { variant: BannerVariant }) {
  const look: Record<BannerVariant, { icon: IconName; iconColor: TextColor }> = {
    neutral: { icon: "information-circle-outline", iconColor: "contentPrimary" },
    error: { icon: "alert-circle-outline", iconColor: "danger" },
    offline: { icon: "cloud-offline-outline", iconColor: "contentPrimary" },
  };

  return {
    container: {
      alignSelf: "stretch" as const,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.md,
      backgroundColor: theme.color.fillSecondary,
    },
    copy: { flex: 1 },
    ...look[variant],
  };
}
