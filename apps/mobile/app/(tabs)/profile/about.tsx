import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { Linking } from "react-native";
import { legalRows } from "@/links/legal-links";
import { copy } from "@/locales";
import { ProfileScroll } from "@/profile/profile-scroll";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, Inset, ListRow, Screen, Stack, Text } from "@/ui";

export default function AboutScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const version = Constants.expoConfig?.version;
  const text = copy.settings.about;

  return (
    <Screen testID="profile-about">
      <DrillHeader title={text.title} backLabel={copy.profile.back} onBack={() => router.back()} />
      <ProfileScroll bottomInset={insets.bottom}>
        <Inset x="lg" y="lg">
          <Stack gap="xs">
            <Text variant="screenTitle">{text.name}</Text>
            <Text variant="body" color="contentSecondary">
              {text.tagline}
            </Text>
          </Stack>
        </Inset>
        {legalRows().map((row) => (
          <ListRow
            key={row.id}
            variant="link"
            title={row.title}
            onPress={() => void Linking.openURL(row.url)}
          />
        ))}
        {version ? <ListRow variant="status" title={text.version} status={version} /> : null}
      </ProfileScroll>
    </Screen>
  );
}
