import { useRouter } from "expo-router";
import { Linking, View } from "react-native";
import Toast from "react-native-toast-message";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import {
  NotificationColumns,
  NotificationRow,
  PushBlockedNotice,
} from "@/profile/notification-row";
import { notificationStyle } from "@/profile/notification-style";
import { buildNotificationSections } from "@/profile/notifications-view-model";
import { ProfileScroll } from "@/profile/profile-scroll";
import { SectionHeading } from "@/profile/section";
import { useNotificationSettings } from "@/profile/use-notification-settings";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Banner, DrillHeader, Screen, Text } from "@/ui";

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const style = notificationStyle(useKitTheme());
  const words = copy.settings.notificationList;
  const { prefs, push, failed, reload, changePush, changeMail } = useNotificationSettings(() =>
    Toast.show({ type: "kitError", position: "bottom", text1: copy.profile.changeFailed }),
  );

  return (
    <Screen testID="profile-notifications">
      <DrillHeader
        title={copy.settings.notifications}
        backLabel={copy.profile.back}
        onBack={() => router.back()}
      />
      <ProfileScroll bottomInset={insets.bottom}>
        {failed ? (
          <Banner
            variant="error"
            title={copy.prefs.loadFailed}
            action={{ label: copy.profile.retry, onPress: () => void reload() }}
          />
        ) : null}
        {prefs ? (
          <>
            {push === "blocked" ? (
              <PushBlockedNotice onOpenSettings={() => void Linking.openSettings()} />
            ) : null}
            <NotificationColumns pushBlocked={push === "blocked"} />
            {buildNotificationSections(prefs, push).map((section) => (
              <View key={section.title}>
                <SectionHeading title={section.title} />
                {section.rows.map((row) => (
                  <NotificationRow
                    key={row.key}
                    row={row}
                    onPush={(on) => row.push && void changePush(row.push.topic, on)}
                    onMail={(on) => row.mail && void changeMail(row.mail.topic, on)}
                  />
                ))}
              </View>
            ))}
            <SectionHeading title={words.alwaysTitle} />
            <View style={style.always}>
              <Text variant="body" color="contentSecondary">
                {words.always}
              </Text>
            </View>
          </>
        ) : null}
      </ProfileScroll>
    </Screen>
  );
}
