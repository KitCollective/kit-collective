import { KIT_TYPE_LABELS_DA } from "@kit/domain";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import { resolvePhotoUrl } from "@/api/collection";
import { fetchFavorites } from "@/api/favorites";
import { useAuth } from "@/auth/AuthProvider";
import { JerseyGrid, JerseyGridLoading } from "@/profile/jersey-grid";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { shortSeason } from "@/profile/profile-view-model";
import { useLoaded } from "@/profile/use-loaded";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, EmptyState, Screen } from "@/ui";

export default function FavoritesScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { accessToken } = useAuth();

  const load = useCallback(async () => {
    if (!accessToken) {
      return [];
    }
    return (await fetchFavorites(accessToken)).favorites;
  }, [accessToken]);
  const { state, reload } = useLoaded(load);
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <Screen testID="profile-favorites-screen">
      <DrillHeader
        title={PROFILE_COPY.favorites}
        backLabel={PROFILE_COPY.back}
        onBack={() => router.back()}
      />
      {state.status === "loading" ? <JerseyGridLoading /> : null}
      {state.status === "error" ? (
        <EmptyState
          title={PROFILE_COPY.loadFailed}
          action={{ label: PROFILE_COPY.retry, onPress: reload }}
        />
      ) : null}
      {state.status === "ready" && state.value.length === 0 ? (
        <EmptyState
          title={PROFILE_COPY.favoritesEmptyTitle}
          body={PROFILE_COPY.favoritesEmptyBody}
          action={{
            label: PROFILE_COPY.findJerseys,
            onPress: () => router.push("/(tabs)/search"),
            testID: "favorites-find",
          }}
        />
      ) : null}
      {state.status === "ready" && state.value.length > 0 ? (
        <JerseyGrid
          bottomInset={insets.bottom}
          tiles={state.value.map((item) => ({
            id: item.userJerseyId,
            photo: { uri: resolvePhotoUrl(item.photoUrl, "grid"), headers },
            club: item.clubLabel,
            season: shortSeason(item.seasonLabel),
            detail: KIT_TYPE_LABELS_DA[item.type],
            onPress: () => router.push(`/(tabs)/search/${item.userJerseyId}`),
            testID: `favorite-${item.userJerseyId}`,
          }))}
        />
      ) : null}
    </Screen>
  );
}
