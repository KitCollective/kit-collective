import type { CollectionJersey } from "@kit/api-contract";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { fetchCollectionJerseys } from "@/api/collection";
import { fetchFavorites } from "@/api/favorites";
import { useAuth } from "@/auth/AuthProvider";
import { type CaptureSource, startCaptureFromSource } from "@/capture/captureSourceFlow";
import { samlingState } from "@/collection/collection-view-model";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { registerPlaceHome, useIsPlaceHomeLive } from "@/navigation/place-homes";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { PlacePagerScreen } from "@/navigation/place-pager-screen";
import { usePlaceOverview } from "@/navigation/use-place-overview";
import { FrontCollection, FrontCollectionLoading } from "@/profile/front-collection";
import { identityCity, profileFront } from "@/profile/profile-front-model";
import { ProfileIdentity } from "@/profile/profile-identity";
import { ProfileScroll } from "@/profile/profile-scroll";
import { profileStyle } from "@/profile/profile-style";
import { profileHomeRows } from "@/profile/profile-view-model";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Button, EmptyState, ListRow, Screen, ScreenHeader, Stack } from "@/ui";

export default function ProfileHomeScreen() {
  return <PlacePagerScreen place="profile" />;
}

function ProfileHome() {
  const style = profileStyle(useKitTheme());
  const insets = useStableSafeAreaInsets();
  const router = useRouter();
  const { user, accessToken, refreshUser, requestPremiumAccess } = useAuth();
  const cachedProfile = usePlaceOverview("profile");
  const isLive = useIsPlaceHomeLive("profile");
  const [favoriteCount, setFavoriteCount] = useState(cachedProfile?.favoriteCount ?? 0);
  // The own jersey list, newest first. Null until it has been loaded once.
  const [jerseys, setJerseys] = useState<CollectionJersey[] | null>(
    () => readPlaceOverview("collection")?.allJerseys ?? null,
  );
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!cachedProfile) {
      return;
    }
    setFavoriteCount(cachedProfile.favoriteCount);
  }, [cachedProfile]);

  const loadFavorites = useCallback(async () => {
    if (!accessToken) {
      setFavoriteCount(0);
      return;
    }
    try {
      const response = await fetchFavorites(accessToken);
      setFavoriteCount(response.favorites.length);
      writePlaceOverview("profile", { favoriteCount: response.favorites.length });
    } catch {
      setFavoriteCount(0);
    }
  }, [accessToken]);

  const loadJerseys = useCallback(async () => {
    if (!accessToken) {
      setJerseys(null);
      return;
    }
    setLoadFailed(false);
    try {
      const response = await fetchCollectionJerseys(accessToken);
      setJerseys(response.jerseys);
    } catch {
      // What is already shown stays; only a first load that fails is an error.
      setLoadFailed(true);
    }
  }, [accessToken]);

  useFocusEffect(
    useCallback(() => {
      if (!isLive) {
        return;
      }
      void loadFavorites();
      void loadJerseys();
      void refreshUser();
    }, [isLive, loadFavorites, loadJerseys, refreshUser]),
  );

  const entitlement = user?.entitlement ?? null;
  const rows = useMemo(
    () => profileHomeRows({ favoriteCount, entitlement, now: new Date() }),
    [favoriteCount, entitlement],
  );
  const front = useMemo(() => profileFront(jerseys ?? []), [jerseys]);
  const state = samlingState({
    loading: jerseys === null && !loadFailed,
    loadFailed,
    jerseyCount: front.jerseyCount,
  });

  const startCaptureFrom = async (source: CaptureSource) => {
    if (await requestPremiumAccess()) {
      startCaptureFromSource(source, { router });
    }
  };
  const openSide = (sideKey: string | null) =>
    router.push({
      pathname: "/(tabs)/profile/collection-by-side",
      params: sideKey ? { side: sideKey } : {},
    });
  const seeAsOthers = () => router.push("/(tabs)/profile/se-som-andre");

  return (
    <Screen testID="profile-home">
      <ScreenHeader
        title={copy.profile.title}
        action={{
          icon: "settings-outline",
          label: copy.profile.settings,
          onPress: () => router.push("/(tabs)/profile/indstillinger"),
          testID: "profile-settings",
        }}
      />
      <ProfileScroll bottomInset={tabBarContentInset(insets.bottom)}>
        <Stack gap="xl">
          {user ? (
            <ProfileIdentity
              variant="label"
              handle={user.handle}
              caption={identityCity(user)}
              avatarUrl={user.avatarUrl}
              accessToken={accessToken}
              trailing={
                <Button
                  size="compact"
                  label={copy.profile.front.edit}
                  onPress={() => router.push("/(tabs)/profile/edit")}
                  testID="profile-edit"
                />
              }
            />
          ) : null}

          {state === "loading" ? <FrontCollectionLoading /> : null}
          {state === "error" ? (
            <EmptyState
              testID="profile-collection-error"
              title={copy.collection.error.title}
              body={copy.collection.error.body}
              action={{ label: copy.collection.error.retry, onPress: () => void loadJerseys() }}
            />
          ) : null}
          {state === "empty" ? (
            <EmptyState
              testID="profile-collection-empty"
              title={copy.collection.empty.title}
              body={copy.collection.empty.body}
              action={{
                label: copy.collection.empty.camera,
                onPress: () => void startCaptureFrom("camera"),
              }}
              secondary={{
                label: copy.collection.empty.gallery,
                onPress: () => void startCaptureFrom("gallery"),
              }}
            />
          ) : null}
          {state === "grid" ? (
            <FrontCollection
              front={front}
              accessToken={accessToken}
              onOpenJersey={(jerseyId) => router.push(`/(tabs)/collection/${jerseyId}`)}
              onOpenSide={openSide}
              onSeeAsOthers={seeAsOthers}
            />
          ) : null}

          <View style={style.rows}>
            {rows.map((row) => (
              <ListRow
                key={row.key}
                flush
                variant="value"
                title={row.label}
                value={row.value}
                onPress={() =>
                  router.push(
                    row.key === "favorites" ? "/(tabs)/profile/favoritter" : "/(tabs)/profile/plus",
                  )
                }
                testID={`profile-${row.key}`}
              />
            ))}
          </View>
        </Stack>
      </ProfileScroll>
    </Screen>
  );
}

registerPlaceHome("profile", ProfileHome);
