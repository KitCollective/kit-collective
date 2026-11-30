import { APPEARANCE_MODES, type AppearanceMode, type UserLocale } from "@kit/domain";
import Constants from "expo-constants";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import Toast from "react-native-toast-message";
import { useAuth } from "@/auth/AuthProvider";
import { useIdentityPrefs } from "@/prefs/use-identity-prefs";
import { birthdayLabel } from "@/profile/birthday";
import { BirthdaySheet } from "@/profile/birthday-sheet";
import { fetchBlockedCollectors } from "@/profile/blocks-api";
import { ChoiceSheet } from "@/profile/choice-sheet";
import { DeleteAccountSheet } from "@/profile/delete-account-sheet";
import { LogOutSheet } from "@/profile/log-out-sheet";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { ProfileScroll } from "@/profile/profile-scroll";
import { Footnote, Gap, SectionHeading } from "@/profile/section";
import {
  APPEARANCE_NAMES,
  LANGUAGE_NAMES,
  OFFERED_LANGUAGES,
  SETTINGS_COPY,
} from "@/profile/settings-copy";
import { loginMethods, maskEmail } from "@/profile/settings-view-model";
import { useLoaded } from "@/profile/use-loaded";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, ListRow, Screen } from "@/ui";

type OpenSheet = "birthday" | "language" | "appearance" | "log-out" | "delete" | null;

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { accessToken, user, refreshUser } = useAuth();
  const { prefs, patchPrefs } = useIdentityPrefs();
  const [open, setOpen] = useState<OpenSheet>(null);
  const close = () => setOpen(null);

  const loadBlocked = useCallback(async () => {
    if (!accessToken) {
      return 0;
    }
    return (await fetchBlockedCollectors(accessToken)).length;
  }, [accessToken]);
  const { state: blocked } = useLoaded(loadBlocked);

  useFocusEffect(
    useCallback(() => {
      void refreshUser().catch(() => undefined);
    }, [refreshUser]),
  );

  async function change(update: { locale?: UserLocale; appearance?: AppearanceMode }) {
    try {
      await patchPrefs(update);
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: PROFILE_COPY.changeFailed });
    }
  }

  const version = Constants.expoConfig?.version;

  return (
    <Screen testID="profile-settings-screen">
      <DrillHeader
        title={SETTINGS_COPY.title}
        backLabel={PROFILE_COPY.back}
        onBack={() => router.back()}
      />
      {user && accessToken ? (
        <ProfileScroll bottomInset={insets.bottom}>
          <SectionHeading title={SETTINGS_COPY.account} />
          <ListRow
            variant="value"
            title={SETTINGS_COPY.email}
            value={maskEmail(user.email)}
            onPress={() => router.push("/(tabs)/profile/skift-email")}
            testID="settings-email"
          />
          <ListRow
            variant="status"
            title={SETTINGS_COPY.loginWith}
            status={loginMethods(user.linkedAccounts)}
          />

          <SectionHeading title={SETTINGS_COPY.aboutYou} />
          <ListRow
            variant="value"
            title={SETTINGS_COPY.birthday}
            value={birthdayLabel(user.birthday) ?? PROFILE_COPY.add}
            onPress={() => setOpen("birthday")}
            testID="settings-birthday"
          />
          <Footnote>{SETTINGS_COPY.privateFact}</Footnote>

          <SectionHeading title={SETTINGS_COPY.app} />
          <ListRow
            variant="link"
            title={SETTINGS_COPY.notifications}
            onPress={() => router.push("/(tabs)/profile/notifications")}
            testID="settings-notifications"
          />
          <ListRow
            variant="value"
            title={SETTINGS_COPY.language}
            value={prefs ? LANGUAGE_NAMES[prefs.locale] : ""}
            onPress={() => setOpen("language")}
            testID="settings-language"
          />
          <ListRow
            variant="value"
            title={SETTINGS_COPY.appearance}
            value={prefs ? APPEARANCE_NAMES[prefs.appearance] : ""}
            onPress={() => setOpen("appearance")}
            testID="settings-appearance"
          />

          <SectionHeading title={SETTINGS_COPY.privacy} />
          <ListRow
            variant="link"
            title={SETTINGS_COPY.privacyChoices}
            onPress={() => router.push("/(tabs)/profile/privatlivsindstillinger")}
          />
          <ListRow
            variant="value"
            title={SETTINGS_COPY.blocked}
            value={blocked.status === "ready" ? String(blocked.value) : ""}
            onPress={() => router.push("/(tabs)/profile/blocked")}
            testID="settings-blocked"
          />
          <ListRow
            variant="link"
            title={SETTINGS_COPY.cookies}
            onPress={() => router.push("/(tabs)/profile/cookie-indstillinger")}
          />
          <ListRow
            variant="link"
            title={SETTINGS_COPY.myData}
            onPress={() => router.push("/(tabs)/profile/administrer-kontodata")}
          />

          <Gap />
          <ListRow
            variant="link"
            title={SETTINGS_COPY.logOut}
            onPress={() => setOpen("log-out")}
            testID="settings-log-out"
          />
          <ListRow
            variant="destructive"
            title={SETTINGS_COPY.deleteAccount}
            onPress={() => setOpen("delete")}
            testID="settings-delete-account"
          />
          {version ? <Footnote>{SETTINGS_COPY.version(version)}</Footnote> : null}

          <BirthdaySheet
            visible={open === "birthday"}
            accessToken={accessToken}
            current={user.birthday}
            onSaved={() => {
              close();
              void refreshUser().catch(() => undefined);
            }}
            onDismiss={close}
          />
          <ChoiceSheet
            visible={open === "language"}
            title={SETTINGS_COPY.language}
            options={OFFERED_LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAMES[value] }))}
            value={prefs?.locale ?? null}
            onChoose={(locale) => void change({ locale })}
            onDismiss={close}
            testID="language-sheet"
          />
          <ChoiceSheet
            visible={open === "appearance"}
            title={SETTINGS_COPY.appearance}
            options={APPEARANCE_MODES.map((value) => ({ value, label: APPEARANCE_NAMES[value] }))}
            value={prefs?.appearance ?? null}
            onChoose={(appearance) => void change({ appearance })}
            onDismiss={close}
            testID="appearance-sheet"
          />
          <LogOutSheet visible={open === "log-out"} onDismiss={close} />
          <DeleteAccountSheet visible={open === "delete"} onDismiss={close} />
        </ProfileScroll>
      ) : null}
    </Screen>
  );
}
