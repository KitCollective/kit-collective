import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { fetchCollectionJerseys } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { SideCollection } from "@/profile/side-collection";
import { useLoaded } from "@/profile/use-loaded";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, Screen } from "@/ui";

/**
 * Samling as the Profil's crest row opens it: Samling's own crest filter with the side chosen,
 * in the Profil stack so that back returns to Profil.
 */
export default function CollectionBySideScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { side } = useLocalSearchParams<{ side?: string }>();
  const { accessToken } = useAuth();
  const [teamKey, setTeamKey] = useState<string | null>(side ?? null);

  const load = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Signed out");
    }
    return (await fetchCollectionJerseys(accessToken)).jerseys;
  }, [accessToken]);
  const { state, reload } = useLoaded(load);

  return (
    <Screen testID="profile-collection-by-side">
      <DrillHeader
        title={copy.collection.header.title}
        backLabel={copy.profile.back}
        backTestID="profile-collection-back"
        onBack={() => router.back()}
      />
      <SideCollection
        state={state}
        onRetry={reload}
        teamKey={teamKey}
        onSelectSide={setTeamKey}
        accessToken={accessToken}
        // A sub-page: the tab bar is hidden here, so only the safe area sits under the list.
        bottomInset={insets.bottom}
        onOpen={(jerseyId) => router.push(`/(tabs)/collection/${jerseyId}`)}
      />
    </Screen>
  );
}
