import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { fetchCollectionJerseys } from "@/api/collection";
import { fetchFavorites } from "@/api/favorites";
import { useAuth } from "@/auth/AuthProvider";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { useKitTheme } from "@/kit-theme";
import { registerPlaceHome, useIsPlaceHomeLive } from "@/navigation/place-homes";
import { writePlaceOverview } from "@/navigation/place-overview-cache";
import { PlacePagerScreen } from "@/navigation/place-pager-screen";
import { usePlaceOverview } from "@/navigation/use-place-overview";
import { FrontStrip } from "@/profile/front-strip";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { ProfileIdentity } from "@/profile/profile-identity";
import { ProfileScroll } from "@/profile/profile-scroll";
import { profileStyle } from "@/profile/profile-style";
import { frontStrip, identityCaption, profileHomeRows } from "@/profile/profile-view-model";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Button, ListRow, Screen, ScreenHeader, Stack } from "@/ui";

export default function ProfileHomeScreen() {
  return <PlacePagerScreen place="profile" />;
}

function ProfileHome() {
  const style = profileStyle(useKitTheme());
  const insets = useStableSafeAreaInsets();
  const router = useRouter();
  const { user, accessToken, refreshUser } = useAuth();
  const cachedProfile = usePlaceOverview("profile");
  const isLive = useIsPlaceHomeLive("profile");
  const [favoriteCount, setFavoriteCount] = useState(cachedProfile?.favoriteCount ?? 0);
  // The number Se som andre shows: only the jerseys other Collectors can see.
  const [visibleJerseyCount, setVisibleJerseyCount] = useState(0);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);

  useEffect(() => {
    if (!cachedProfile) {
      return;
    }
    setFavoriteCount(cachedProfile.favoriteCount);
  }, [cachedProfile]);

  const refreshCounts = useCallback(async () => {
    if (!accessToken) {
      setFavoriteCount(0);
      setVisibleJerseyCount(0);
      setPhotoUrls([]);
      return;
    }

    try {
      const response = await fetchFavorites(accessToken);
      setFavoriteCount(response.favorites.length);
      writePlaceOverview("profile", { favoriteCount: response.favorites.length });
    } catch {
      setFavoriteCount(0);
    }

    try {
      const response = await fetchCollectionJerseys(accessToken);
      setVisibleJerseyCount(response.jerseys.filter((jersey) => !jersey.private).length);
      setPhotoUrls(frontStrip(response.jerseys));
    } catch {
      setVisibleJerseyCount(0);
      setPhotoUrls([]);
    }
  }, [accessToken]);

  useFocusEffect(
    useCallback(() => {
      if (!isLive) {
        return;
      }
      void refreshCounts();
      void refreshUser();
    }, [isLive, refreshCounts, refreshUser]),
  );

  const entitlement = user?.entitlement ?? null;
  const rows = useMemo(
    () => profileHomeRows({ favoriteCount, entitlement, now: new Date() }),
    [favoriteCount, entitlement],
  );

  return (
    <Screen testID="profile-home">
      <ScreenHeader
        title={PROFILE_COPY.title}
        action={{
          icon: "settings-outline",
          label: PROFILE_COPY.settings,
          onPress: () => router.push("/(tabs)/profile/indstillinger"),
          testID: "profile-settings",
        }}
      />
      <ProfileScroll bottomInset={tabBarContentInset(insets.bottom)}>
        <Stack gap="lg">
          {user ? (
            <ProfileIdentity
              handle={user.handle}
              caption={identityCaption({
                city: user.city,
                countryLabel: user.countryLabel,
                showCity: user.showCity,
                jerseyCount: visibleJerseyCount,
              })}
              avatarUrl={user.avatarUrl}
              accessToken={accessToken}
            />
          ) : null}

          <View style={style.twoButtons}>
            <View style={style.half}>
              <Button
                label={PROFILE_COPY.editProfile}
                variant="secondary"
                onPress={() => router.push("/(tabs)/profile/edit")}
              />
            </View>
            <View style={style.half}>
              <Button
                label={PROFILE_COPY.seeAsOthers}
                variant="secondary"
                disabled={!user}
                onPress={() => router.push("/(tabs)/profile/se-som-andre")}
              />
            </View>
          </View>

          <FrontStrip photoUrls={photoUrls} accessToken={accessToken} />

          <View>
            {rows.map((row) =>
              row.key === "favorites" ? (
                <ListRow
                  key={row.key}
                  variant="value"
                  title={row.label}
                  value={row.value}
                  onPress={() => router.push("/(tabs)/profile/favoritter")}
                  testID="profile-favorites"
                />
              ) : (
                <ListRow
                  key={row.key}
                  variant="value"
                  title={row.label}
                  value={row.value}
                  onPress={() => router.push("/(tabs)/profile/plus")}
                  testID="profile-plus"
                />
              ),
            )}
          </View>
        </Stack>
      </ProfileScroll>
    </Screen>
  );
}

registerPlaceHome("profile", ProfileHome);
