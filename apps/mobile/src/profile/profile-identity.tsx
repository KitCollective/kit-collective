import type { ReactNode } from "react";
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
  trailing,
}: {
  handle: string;
  caption: string | null;
  avatarUrl: string | null;
  accessToken: string | null;
  /** Se som andre prints the name larger; the Profil front prints it as a label. */
  variant?: "heading" | "title" | "label";
  /** One quiet action beside the identity. */
  trailing?: ReactNode;
}) {
  const style = profileStyle(useKitTheme());

  return (
    <View style={[style.identity, trailing ? style.identityWraps : null]}>
      <Avatar
        name={handle}
        label={copy.profile.avatar}
        uri={resolveAvatarUrl(avatarUrl)}
        headers={accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined}
        size="lg"
      />
      <View style={[style.identityText, trailing ? style.identityTextBesideAction : null]}>
        <Text variant={variant} accessibilityRole="header">
          {handle}
        </Text>
        {caption ? (
          <Text variant="caption" color="contentSecondary">
            {caption}
          </Text>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}
