import type { IdentityBlockedCollector } from "@kit/api-contract";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { BlockedRow, UnblockSheet } from "@/profile/blocked-collectors";
import { fetchBlockedCollectors } from "@/profile/blocks-api";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { ProfileScroll } from "@/profile/profile-scroll";
import { BLOCKED_COPY, SETTINGS_COPY } from "@/profile/settings-copy";
import { useLoaded } from "@/profile/use-loaded";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, EmptyState, Inset, Screen, Stack, Text } from "@/ui";

export default function BlockedCollectorsScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { accessToken } = useAuth();
  /** The Collector whose block is being asked about. */
  const [asking, setAsking] = useState<IdentityBlockedCollector | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) {
      return [];
    }
    return fetchBlockedCollectors(accessToken);
  }, [accessToken]);
  const { state, reload } = useLoaded(load);

  return (
    <Screen testID="profile-blocked">
      <DrillHeader
        title={SETTINGS_COPY.blocked}
        backLabel={PROFILE_COPY.back}
        onBack={() => router.back()}
      />
      {state.status === "error" ? (
        <EmptyState
          title={PROFILE_COPY.loadFailed}
          action={{ label: PROFILE_COPY.retry, onPress: reload }}
        />
      ) : null}
      {state.status === "ready" && state.value.length === 0 ? (
        <Inset x="lg" y="lg">
          <Stack gap="sm">
            <Text variant="title" accessibilityRole="header">
              {BLOCKED_COPY.emptyTitle}
            </Text>
            <Text variant="body" color="contentSecondary">
              {BLOCKED_COPY.emptyBody}
            </Text>
          </Stack>
        </Inset>
      ) : null}
      {state.status === "ready" ? (
        <ProfileScroll bottomInset={insets.bottom}>
          {state.value.map((collector) => (
            <BlockedRow
              key={collector.collectorId}
              handle={collector.handle}
              onLift={() => setAsking(collector)}
            />
          ))}
        </ProfileScroll>
      ) : null}
      {accessToken ? (
        <UnblockSheet
          accessToken={accessToken}
          collector={asking}
          onLifted={() => {
            setAsking(null);
            reload();
          }}
          onDismiss={() => setAsking(null)}
        />
      ) : null}
    </Screen>
  );
}
