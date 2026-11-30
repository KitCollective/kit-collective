import { useRouter } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/auth/AuthProvider";
import {
  DrillHeader,
  ListNavigateRow,
  ListSwitchRow,
  ProfileFlatSection,
  ProfileRowDivider,
} from "@/components/profile-ui";
import { copy } from "@/locales";
import { useIdentityPrefs } from "@/prefs/use-identity-prefs";
import { space } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";

export default function PrivacySettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { accessToken } = useAuth();
  const { prefs, loading, patchPrefs } = useIdentityPrefs();

  const toggle = (
    field: "privacyPersonalised" | "privacyRecentlySeen" | "privacyFavoriteNotifications",
    value: boolean,
  ) => {
    if (!accessToken || !prefs) {
      return;
    }
    void patchPrefs({ [field]: value });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <View style={{ paddingTop: insets.top }}>
        <DrillHeader title={copy.settings.privacyScreen.title} onBack={() => router.back()} />
      </View>
      {loading || !prefs ? (
        <ActivityIndicator style={styles.loader} color={theme.fillPrimary} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ProfileFlatSection>
            <ListSwitchRow
              title={copy.settings.privacyScreen.personalised}
              helper={copy.settings.privacyScreen.personalisedHelper}
              value={prefs.privacyPersonalised}
              onValueChange={(value) => toggle("privacyPersonalised", value)}
            />
            <ProfileRowDivider />
            <ListSwitchRow
              title={copy.settings.privacyScreen.recentlySeen}
              helper={copy.settings.privacyScreen.recentlySeenHelper}
              value={prefs.privacyRecentlySeen}
              onValueChange={(value) => toggle("privacyRecentlySeen", value)}
            />
            <ProfileRowDivider />
            <ListSwitchRow
              title={copy.settings.privacyScreen.favoriteNotifications}
              helper={copy.settings.privacyScreen.favoriteNotificationsHelper}
              value={prefs.privacyFavoriteNotifications}
              onValueChange={(value) => toggle("privacyFavoriteNotifications", value)}
            />
            <ProfileRowDivider />
            <ListNavigateRow
              title={copy.settings.privacyScreen.accountData}
              icon="download-outline"
              onPress={() => router.push("/(tabs)/profile/administrer-kontodata")}
            />
          </ProfileFlatSection>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: space.insetMd,
  },
  content: {
    paddingBottom: space.insetLg,
  },
  loader: {
    marginTop: space.insetLg,
  },
});
