import type { IdentityPrefs } from "@kit/api-contract";
import { useRouter } from "expo-router";
import Toast from "react-native-toast-message";
import { copy } from "@/locales";
import { useIdentityPrefs } from "@/prefs/use-identity-prefs";
import { ProfileScroll } from "@/profile/profile-scroll";
import { SectionHeading } from "@/profile/section";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, ListRow, Screen } from "@/ui";

type Switch = "pushEnabled" | "pushHighPriority" | "pushOther" | "emailNews" | "emailHighPriority";

/** The two old notification pages in one list. Ticket 32 replaces the switches. */
export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { prefs, patchPrefs } = useIdentityPrefs();

  async function change(update: Partial<IdentityPrefs>) {
    try {
      await patchPrefs(update);
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: copy.profile.changeFailed });
    }
  }

  const row = (field: Switch, title: string, helper?: string) =>
    prefs ? (
      <ListRow
        variant="switch"
        title={title}
        helper={helper}
        on={prefs[field]}
        disabled={(field === "pushHighPriority" || field === "pushOther") && !prefs.pushEnabled}
        onChange={(value) => void change({ [field]: value })}
        testID={`notification-${field}`}
      />
    ) : null;

  return (
    <Screen testID="profile-notifications">
      <DrillHeader
        title={copy.settings.notifications}
        backLabel={copy.profile.back}
        onBack={() => router.back()}
      />
      <ProfileScroll bottomInset={insets.bottom}>
        <SectionHeading title={copy.settings.notificationList.pushSection} />
        {row("pushEnabled", copy.settings.notificationList.pushEnabled)}
        {row(
          "pushHighPriority",
          copy.settings.notificationList.pushHighPriority,
          copy.settings.notificationList.pushHighPriorityHelper,
        )}
        {row(
          "pushOther",
          copy.settings.notificationList.pushOther,
          copy.settings.notificationList.pushOtherHelper,
        )}
        <SectionHeading title={copy.settings.notificationList.mailSection} />
        {row(
          "emailNews",
          copy.settings.notificationList.mailNews,
          copy.settings.notificationList.mailNewsHelper,
        )}
        {row(
          "emailHighPriority",
          copy.settings.notificationList.mailHighPriority,
          copy.settings.notificationList.mailHighPriorityHelper,
        )}
      </ProfileScroll>
    </Screen>
  );
}
