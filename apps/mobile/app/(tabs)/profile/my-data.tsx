import { useRouter } from "expo-router";
import { useCallback } from "react";
import { fetchAccountExport } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { ProfileScroll } from "@/profile/profile-scroll";
import { useLoaded } from "@/profile/use-loaded";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, EmptyState, Inset, ListRow, Screen, Stack, Text } from "@/ui";

export default function MyDataScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { accessToken } = useAuth();
  const text = copy.settings.accountData;

  const load = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Signed out");
    }
    return fetchAccountExport(accessToken);
  }, [accessToken]);
  const { state, reload } = useLoaded(load);

  return (
    <Screen testID="profile-my-data">
      <DrillHeader title={text.title} backLabel={copy.profile.back} onBack={() => router.back()} />
      {state.status === "error" ? (
        <EmptyState
          title={text.loadFailed}
          action={{ label: copy.profile.retry, onPress: reload }}
        />
      ) : null}
      {state.status === "ready" ? (
        <ProfileScroll bottomInset={insets.bottom}>
          <Inset x="lg" y="lg">
            <Stack gap="xxs">
              <Text variant="numberXl">{String(state.value.userJerseyIds.length)}</Text>
              <Text variant="caption" color="contentSecondary">
                {text.jerseys(state.value.userJerseyIds.length)}
              </Text>
            </Stack>
          </Inset>
          <ListRow variant="status" title={text.username} status={state.value.handle} />
          <ListRow variant="status" title={text.email} status={state.value.email} />
        </ProfileScroll>
      ) : null}
    </Screen>
  );
}
