import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { fetchCollectionJerseys, resolvePhotoUrl } from "@/api/collection";
import { fetchCurrentUser, resolveAvatarUrl } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { JerseyGrid, JerseyGridLoading } from "@/profile/jersey-grid";
import { type OwnViewTab, ownProfileView } from "@/profile/own-view-model";
import { identityCaption } from "@/profile/profile-view-model";
import { useLoaded } from "@/profile/use-loaded";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Avatar, DrillHeader, EmptyState, Inset, Screen, Stack, Text, TextTabs } from "@/ui";

/**
 * Se som andre: the Peer Profil as others get it, without Rapportér, Blokér or Skriv besked, and
 * with tiles that do not open: the foreign jersey route reads one's own jersey as not found.
 */
export default function SeeAsOthersScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { accessToken } = useAuth();
  const [tab, setTab] = useState<OwnViewTab>("all");

  const load = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Signed out");
    }
    const [profile, collection] = await Promise.all([
      fetchCurrentUser(accessToken),
      fetchCollectionJerseys(accessToken),
    ]);
    return { profile, jerseys: collection.jerseys };
  }, [accessToken]);
  const { state, reload } = useLoaded(load);

  const ready = state.status === "ready" ? state.value : null;
  const view = ready ? ownProfileView(ready.jerseys, tab) : null;
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <Screen testID="profile-own-view">
      <DrillHeader
        title={ready?.profile.handle ?? ""}
        caption={
          ready
            ? identityCaption({
                city: ready.profile.city,
                countryLabel: ready.profile.countryLabel,
                showCity: ready.profile.showCity,
                jerseyCount: ownProfileView(ready.jerseys, "all").tiles.length,
              })
            : null
        }
        mark={
          ready ? (
            <Avatar
              name={ready.profile.handle}
              label={copy.profile.avatar}
              uri={resolveAvatarUrl(ready.profile.avatarUrl)}
              headers={headers}
              size="sm"
            />
          ) : undefined
        }
        backLabel={copy.profile.back}
        onBack={() => router.back()}
        backTestID="profile-own-view-back"
      />
      {state.status === "loading" ? <JerseyGridLoading /> : null}
      {state.status === "error" ? (
        <EmptyState
          title={copy.profile.loadFailed}
          action={{ label: copy.profile.retry, onPress: reload }}
        />
      ) : null}
      {ready && view ? (
        <JerseyGrid
          bottomInset={insets.bottom}
          header={
            <Stack gap="md">
              {ready.profile.aboutMe ? (
                <Inset x="lg">
                  <Text variant="body">{ready.profile.aboutMe}</Text>
                </Inset>
              ) : null}
              <TextTabs tabs={view.tabs} value={tab} onChange={setTab} />
              {view.tiles.length === 0 ? (
                <Inset x="lg">
                  <Stack gap="sm">
                    <Text variant="title">{copy.profile.ownEmptyTitle}</Text>
                    <Text variant="body" color="contentSecondary">
                      {copy.profile.ownEmptyBody}
                    </Text>
                  </Stack>
                </Inset>
              ) : null}
            </Stack>
          }
          tiles={view.tiles.map((tile) => {
            const photo = tile.jersey.photos[0];
            return {
              id: tile.id,
              photo: photo ? { uri: resolvePhotoUrl(photo.photoUrl, "grid"), headers } : undefined,
              club: tile.club,
              crestUri: tile.markUrl ? resolvePhotoUrl(tile.markUrl) : undefined,
              crestHeaders: headers,
              season: tile.season,
              detail: tile.detail,
              testID: `own-view-${tile.id}`,
            };
          })}
        />
      ) : null}
    </Screen>
  );
}
