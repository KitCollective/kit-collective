import { View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { useKitTheme } from "@/kit-theme";
import { JerseyPhoto } from "@/ui";
import { profileStyle } from "./profile-style";

/** Up to three of the Collector's own jerseys, edge to edge. Decoration, not a control. */
export function FrontStrip({
  photoUrls,
  accessToken,
}: {
  photoUrls: string[];
  accessToken: string | null;
}) {
  const style = profileStyle(useKitTheme());
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  if (photoUrls.length === 0) {
    return null;
  }

  return (
    <View
      style={style.strip}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {photoUrls.map((photoUrl) => (
        <View key={photoUrl} style={style.stripPhoto}>
          <JerseyPhoto
            variant="strip"
            source={{ uri: resolvePhotoUrl(photoUrl, "grid"), headers }}
          />
        </View>
      ))}
    </View>
  );
}
