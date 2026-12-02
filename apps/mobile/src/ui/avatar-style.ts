import type { Theme } from "@/kit-theme/theme";
import { localeTag } from "@/locales";

export type AvatarSize = keyof Theme["size"]["avatar"];

export function avatarStyle(theme: Theme, { size }: { size: AvatarSize }) {
  const side = theme.size.avatar[size];

  return {
    box: {
      width: side,
      height: side,
      borderRadius: theme.radius.pill,
      overflow: "hidden" as const,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: theme.color.fillTertiary,
    },
    initialVariant: size === "lg" ? ("seasonSm" as const) : ("headingSm" as const),
  };
}

export function avatarInitial(name: string): string {
  return name.trim().charAt(0).toLocaleUpperCase(localeTag()) || "?";
}
