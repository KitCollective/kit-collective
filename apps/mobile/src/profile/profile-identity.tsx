import { View } from "react-native";
import { resolveAvatarUrl } from "@/api/identity";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Avatar, Text } from "@/ui";
import { profileStyle } from "./profile-style";

/** Avatar, Handle and the city and count line. */
export function ProfileIdentity({
  handle,
  caption,
  avatarUrl,
  accessToken,
  variant = "heading",
}: {
  handle: string;
  caption: string | null;
  avatarUrl: string | null;
  accessToken: string | null;
  /** Se som andre prints the name larger. */
  variant?: "heading" | "title";
}) {
  const style = profileStyle(useKitTheme());

  return (
    <View style={style.identity}>
      <Avatar
        name={handle}
        label={copy.profile.avatar}
        uri={resolveAvatarUrl(avatarUrl)}
        headers={accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined}
        size="lg"
      />
      <View style={style.identityText}>
        <Text variant={variant} accessibilityRole="header">
          {handle}
        </Text>
        {caption ? (
          <Text variant="caption" color="contentSecondary">
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
