import type { IdentityPrefs } from "@kit/api-contract";
import { useRouter } from "expo-router";
import Toast from "react-native-toast-message";
import { useIdentityPrefs } from "@/prefs/use-identity-prefs";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { ProfileScroll } from "@/profile/profile-scroll";
import { SectionHeading } from "@/profile/section";
import { NOTIFICATION_COPY, SETTINGS_COPY } from "@/profile/settings-copy";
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
      Toast.show({ type: "kitError", position: "bottom", text1: PROFILE_COPY.changeFailed });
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
        title={SETTINGS_COPY.notifications}
        backLabel={PROFILE_COPY.back}
        onBack={() => router.back()}
      />
      <ProfileScroll bottomInset={insets.bottom}>
        <SectionHeading title={NOTIFICATION_COPY.pushSection} />
        {row("pushEnabled", NOTIFICATION_COPY.pushEnabled)}
        {row(
          "pushHighPriority",
          NOTIFICATION_COPY.pushHighPriority,
          NOTIFICATION_COPY.pushHighPriorityHelper,
        )}
        {row("pushOther", NOTIFICATION_COPY.pushOther, NOTIFICATION_COPY.pushOtherHelper)}
        <SectionHeading title={NOTIFICATION_COPY.mailSection} />
        {row("emailNews", NOTIFICATION_COPY.mailNews, NOTIFICATION_COPY.mailNewsHelper)}
        {row(
          "emailHighPriority",
          NOTIFICATION_COPY.mailHighPriority,
          NOTIFICATION_COPY.mailHighPriorityHelper,
        )}
      </ProfileScroll>
    </Screen>
  );
}
