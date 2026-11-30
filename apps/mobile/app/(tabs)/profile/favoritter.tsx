import { KIT_TYPE_LABELS_DA } from "@kit/domain";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import { resolvePhotoUrl } from "@/api/collection";
import { fetchFavorites } from "@/api/favorites";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { JerseyGrid, JerseyGridLoading } from "@/profile/jersey-grid";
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
        title={copy.profile.favorites}
        backLabel={copy.profile.back}
        onBack={() => router.back()}
      />
      {state.status === "loading" ? <JerseyGridLoading /> : null}
      {state.status === "error" ? (
        <EmptyState
          title={copy.profile.loadFailed}
          action={{ label: copy.profile.retry, onPress: reload }}
        />
      ) : null}
      {state.status === "ready" && state.value.length === 0 ? (
        <EmptyState
          title={copy.profile.favoritesEmptyTitle}
          body={copy.profile.favoritesEmptyBody}
          action={{
            label: copy.profile.findJerseys,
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
