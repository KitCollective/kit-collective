import type { IdentityPrefs } from "@kit/api-contract";
import { useRouter } from "expo-router";
import Toast from "react-native-toast-message";
import { copy } from "@/locales";
import { forgetPlaceOverview } from "@/navigation/place-overview-cache";
import { useIdentityPrefs } from "@/prefs/use-identity-prefs";
import { ProfileScroll } from "@/profile/profile-scroll";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, ListRow, Screen } from "@/ui";

export default function PrivacyChoicesScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { prefs, patchPrefs } = useIdentityPrefs();
  const text = copy.settings.privacyScreen;

  async function change(update: Partial<IdentityPrefs>) {
    try {
      await patchPrefs(update);
      // Søg's kept copy still holds what the switch just changed.
      forgetPlaceOverview("search");
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: copy.profile.changeFailed });
    }
  }

  return (
    <Screen testID="profile-privacy-choices">
      <DrillHeader title={text.title} backLabel={copy.profile.back} onBack={() => router.back()} />
      <ProfileScroll bottomInset={insets.bottom}>
        {prefs ? (
          <>
            <ListRow
              variant="switch"
              title={text.personalised}
              helper={text.personalisedHelper}
              on={prefs.privacyPersonalised}
              onChange={(value) => void change({ privacyPersonalised: value })}
              testID="privacy-personalised"
            />
            <ListRow
              variant="switch"
              title={text.recentlySeen}
              helper={text.recentlySeenHelper}
              on={prefs.privacyRecentlySeen}
              onChange={(value) => void change({ privacyRecentlySeen: value })}
              testID="privacy-recently-seen"
            />
          </>
        ) : null}
        <ListRow
          variant="link"
          title={text.notifications}
          onPress={() => router.push("/(tabs)/profile/notifications")}
        />
        <ListRow
          variant="link"
          title={copy.settings.dataConsent}
          onPress={() => router.push("/(tabs)/profile/data-consent")}
        />
      </ProfileScroll>
    </Screen>
  );
}
