import { Image, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Text } from "@/ui";

export type AvatarSize = "lg" | "md" | "sm";

type AvatarProps = {
  handle: string;
  uri?: string | null;
  uriHeaders?: Record<string, string>;
  size?: AvatarSize;
};

function initialsFromHandle(handle: string): string {
  const trimmed = handle.trim();
  if (!trimmed) {
    return "?";
  }
  return trimmed.charAt(0).toUpperCase();
}

/**
 * Avatar primitive (docs/design-system.md → Components → Avatar).
 * Photo or handle initials on a quiet fill — never the KC monogram.
 */
export function Avatar({ handle, uri, uriHeaders, size = "lg" }: AvatarProps) {
  const theme = useKitTheme();
  const dimension = {
    lg: theme.size.avatar.lg,
    md: theme.size.row,
    sm: theme.size.hitTarget,
  }[size];
  // The lock sets the fallback initials in `label` at `sm` and `headingSm` above it.
  const initialsVariant = size === "sm" ? "label" : "headingSm";
  const circle = {
    width: dimension,
    height: dimension,
    borderRadius: theme.radius.pill,
    overflow: "hidden" as const,
    backgroundColor: theme.color.fillTertiary,
  };

  if (uri) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        source={{ uri, headers: uriHeaders }}
        resizeMode="cover"
        style={circle}
      />
    );
  }

  return (
    <View
      accessibilityLabel={copy.profile.avatarFor(handle)}
      style={[circle, { alignItems: "center", justifyContent: "center" }]}
    >
      <Text variant={initialsVariant}>{initialsFromHandle(handle)}</Text>
    </View>
  );
}
