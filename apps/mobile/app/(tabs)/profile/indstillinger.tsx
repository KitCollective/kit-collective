import { APPEARANCE_MODES, type AppearanceMode, type UserLocale } from "@kit/domain";
import Constants from "expo-constants";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import Toast from "react-native-toast-message";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { OFFERED_LANGUAGES } from "@/prefs/offered-languages";
import { useIdentityPrefs } from "@/prefs/use-identity-prefs";
import { birthdayLabel } from "@/profile/birthday";
import { BirthdaySheet } from "@/profile/birthday-sheet";
import { fetchBlockedCollectors } from "@/profile/blocks-api";
import { ChoiceSheet } from "@/profile/choice-sheet";
import { DeleteAccountSheet } from "@/profile/delete-account-sheet";
import { LogOutSheet } from "@/profile/log-out-sheet";
import { ProfileScroll } from "@/profile/profile-scroll";
import { Footnote, Gap, SectionHeading } from "@/profile/section";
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

  async function change(update: {
    locale?: UserLocale;
    appearance?: AppearanceMode;
    newJerseysPrivate?: boolean;
  }) {
    try {
      await patchPrefs(update);
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: copy.profile.changeFailed });
    }
  }

  const version = Constants.expoConfig?.version;

  return (
    <Screen testID="profile-settings-screen">
      <DrillHeader
        title={copy.settings.title}
        backLabel={copy.profile.back}
        onBack={() => router.back()}
      />
      {user && accessToken ? (
        <ProfileScroll bottomInset={insets.bottom}>
          <SectionHeading title={copy.settings.account} />
          <ListRow
            variant="value"
            title={copy.settings.email}
            value={maskEmail(user.email)}
            onPress={() => router.push("/(tabs)/profile/skift-email")}
            testID="settings-email"
          />
          <ListRow
            variant="status"
            title={copy.settings.loginWith}
            status={loginMethods(user.linkedAccounts)}
          />

          <SectionHeading title={copy.settings.aboutYou} />
          <ListRow
            variant="value"
            title={copy.settings.birthday}
            value={birthdayLabel(user.birthday) ?? copy.profile.add}
            onPress={() => setOpen("birthday")}
            testID="settings-birthday"
          />
          <Footnote>{copy.settings.privateFact}</Footnote>

          <SectionHeading title={copy.settings.app} />
          <ListRow
            variant="link"
            title={copy.settings.notifications}
            onPress={() => router.push("/(tabs)/profile/notifications")}
            testID="settings-notifications"
          />
          <ListRow
            variant="value"
            title={copy.settings.language}
            value={prefs ? copy.settings.languageNames[prefs.locale] : ""}
            onPress={() => setOpen("language")}
            testID="settings-language"
          />
          <ListRow
            variant="value"
            title={copy.settings.appearance}
            value={prefs ? copy.settings.appearanceNames[prefs.appearance] : ""}
            onPress={() => setOpen("appearance")}
            testID="settings-appearance"
          />
          <ListRow
            variant="link"
            title={copy.settings.helpAndContact}
            onPress={() => router.push("/(tabs)/profile/help")}
            testID="settings-help"
          />
          <ListRow
            variant="link"
            title={copy.settings.aboutKit}
            onPress={() => router.push("/(tabs)/profile/about")}
            testID="settings-about"
          />

          <SectionHeading title={copy.settings.privacy} />
          <ListRow
            variant="link"
            title={copy.settings.privacyChoices}
            onPress={() => router.push("/(tabs)/profile/privatlivsindstillinger")}
          />
          <ListRow
            variant="value"
            title={copy.settings.blocked}
            value={blocked.status === "ready" ? String(blocked.value) : ""}
            onPress={() => router.push("/(tabs)/profile/blocked")}
            testID="settings-blocked"
          />
          <ListRow
            variant="link"
            title={copy.settings.dataConsent}
            onPress={() => router.push("/(tabs)/profile/data-consent")}
            testID="settings-data-consent"
          />
          <ListRow
            variant="switch"
            title={copy.settings.newJerseysPrivate}
            on={prefs?.newJerseysPrivate ?? false}
            disabled={!prefs}
            onChange={(newJerseysPrivate) => void change({ newJerseysPrivate })}
            testID="settings-new-jerseys-private"
          />
          <ListRow
            variant="link"
            title={copy.settings.exportCollection}
            onPress={() => router.push("/(tabs)/profile/export-collection")}
            testID="settings-export"
          />

          <Gap />
          <ListRow
            variant="link"
            title={copy.settings.logOut}
            onPress={() => setOpen("log-out")}
            testID="settings-log-out"
          />
          <ListRow
            variant="destructive"
            title={copy.settings.deleteAccount}
            onPress={() => setOpen("delete")}
            testID="settings-delete-account"
          />
          {version ? <Footnote>{copy.settings.version(version)}</Footnote> : null}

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
            title={copy.settings.language}
            options={OFFERED_LANGUAGES.map((value) => ({
              value,
              label: copy.settings.languageNames[value],
            }))}
            value={prefs?.locale ?? null}
            onChoose={(locale) => void change({ locale })}
            onDismiss={close}
            testID="language-sheet"
          />
          <ChoiceSheet
            visible={open === "appearance"}
            title={copy.settings.appearance}
            options={APPEARANCE_MODES.map((value) => ({
              value,
              label: copy.settings.appearanceNames[value],
            }))}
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
