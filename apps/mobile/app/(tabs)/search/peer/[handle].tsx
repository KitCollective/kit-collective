import type { IdentityPeerProfile } from "@kit/api-contract";
import { formatProfileLocationCaption } from "@kit/domain";
import { type Href, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { fetchDiscoverJerseys } from "@/api/bidding";
import {
  fetchPeerJerseys,
  fetchPeerProfileByHandle,
  PeerProfileFetchError,
  resolvePeerAvatarUrl,
} from "@/api/peer-profile";
import { useAuth } from "@/auth/AuthProvider";
import { peerThreadHref } from "@/inbox/thread-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { collectorCaption, collectorTabs, drillTiles } from "@/search/browse-view-model";
import { sitsAboveForeignJersey } from "@/search/foreign-jersey-route";
import { JerseyGrid } from "@/search/jersey-grid";
import { ModerationSheet } from "@/search/moderation-sheet";
import { PageBlock, PageTabs } from "@/search/page-identity";
import { SearchScroll } from "@/search/search-section";
import { SearchFailureBanner, SearchLoading, SearchNotice } from "@/search/search-states";
import { useSearchLoad } from "@/search/use-search-load";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Avatar, Button, DrillHeader, Screen, Text, TextTabs } from "@/ui";

export default function PeerProfileScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { accessToken, user } = useAuth();
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const [tab, setTab] = useState<"all" | "open">("all");
  const [moreOpen, setMoreOpen] = useState(false);

  const load = useCallback(async () => {
    const token = accessToken ?? "";
    let profile: IdentityPeerProfile;
    try {
      profile = await fetchPeerProfileByHandle(token, handle ?? "");
    } catch (caught) {
      if (caught instanceof PeerProfileFetchError && caught.status === 404) {
        return { profile: null, jerseys: [], openIds: null };
      }
      throw caught;
    }
    const [{ jerseys }, openIds] = await Promise.all([
      fetchPeerJerseys(token, profile.id),
      // The discover list never holds one's own jerseys; unknown means no Åbne for bud tab.
      fetchDiscoverJerseys(token)
        .then((open) => new Set(open.jerseys.map((jersey) => jersey.id)))
        .catch(() => null),
    ]);
    return { profile, jerseys, openIds };
  }, [accessToken, handle]);
  const { value, loading, failure, reload } = useSearchLoad(load, Boolean(accessToken && handle));

  const profile = value?.profile ?? null;
  // Se som andre: the Collector looks at their own Peer Profil. No Rapportér, Blokér or Skriv besked,
  // and the tiles do not open the foreign jersey route, which reads their own jersey as not found.
  const isOwnView = profile !== null && user?.id === profile.id;
  const tabs = collectorTabs(value?.jerseys ?? [], isOwnView ? null : (value?.openIds ?? null));
  const shown = tab === "open" && tabs.openForBid ? tabs.openForBid : tabs.all;
  const avatarUri = profile ? resolvePeerAvatarUrl(profile.avatarUrl) : null;

  // Above a foreign jersey this screen is part of a full-screen modal over the Søg tab: a push into
  // the Indbakke tab alone opens the thread behind it (as the jersey dock does). Close the Søg
  // stack first.
  const handleWriteMessage = () => {
    if (!profile) {
      return;
    }
    const state = navigation.getState();
    if (
      state &&
      sitsAboveForeignJersey(
        state.routes.map((candidate) => candidate.name),
        state.index,
      )
    ) {
      router.dismissAll();
    }
    // SAFETY: the view-model builds only routes that exist under app/(tabs).
    router.push(peerThreadHref(profile.id) as Href);
  };

  return (
    <Screen testID="peer-profile">
      <DrillHeader
        title={profile?.handle ?? handle ?? ""}
        caption={
          profile
            ? collectorCaption(
                formatProfileLocationCaption(profile.city, profile.countryLabel, profile.showCity),
                tabs.all.jerseys.length,
              )
            : null
        }
        mark={
          profile ? (
            <Avatar
              name={profile.handle}
              label={profile.handle}
              uri={avatarUri}
              headers={
                accessToken && avatarUri ? { Authorization: `Bearer ${accessToken}` } : undefined
              }
              size="sm"
            />
          ) : undefined
        }
        backLabel={copy.search.back}
        onBack={() => router.back()}
        action={
          !profile || isOwnView
            ? undefined
            : {
                icon: "ellipsis-horizontal",
                label: copy.search.peer.moreActions,
                onPress: () => setMoreOpen(true),
                testID: "peer-profile-more",
              }
        }
      />
      {loading ? (
        <SearchLoading />
      ) : failure ? (
        <SearchFailureBanner
          failure={failure}
          onRetry={reload}
          title={copy.search.peer.failedTitle}
        />
      ) : !profile ? (
        <SearchNotice
          title={copy.search.peer.notFound}
          action={{
            label: copy.search.back,
            onPress: () => router.back(),
            testID: "peer-profile-not-found-back",
          }}
        />
      ) : (
        <SearchScroll bottomInset={Math.max(insets.bottom, theme.space.lg)}>
          {profile.aboutMe ? (
            <PageBlock>
              <Text variant="body">{profile.aboutMe}</Text>
            </PageBlock>
          ) : null}
          {isOwnView ? null : (
            <PageBlock>
              <Button
                label={copy.search.peer.writeMessage}
                testID="peer-profile-write"
                variant="primary"
                onPress={handleWriteMessage}
              />
            </PageBlock>
          )}
          {tabs.openForBid ? (
            <PageTabs>
              <TextTabs
                tabs={[
                  { value: "all", label: tabs.all.label, testID: "peer-tab-all" },
                  { value: "open", label: tabs.openForBid.label, testID: "peer-tab-open" },
                ]}
                value={tab}
                onChange={setTab}
              />
            </PageTabs>
          ) : null}
          {shown.jerseys.length === 0 ? (
            <SearchNotice
              title={copy.search.peer.noJerseysTitle}
              body={
                tab === "open" ? copy.search.peer.noOpenForBidBody : copy.search.peer.noVisibleBody
              }
            />
          ) : (
            <JerseyGrid
              tiles={drillTiles("club", shown.jerseys)}
              accessToken={accessToken}
              onOpen={(href) => {
                if (!isOwnView) {
                  router.push(href);
                }
              }}
            />
          )}
        </SearchScroll>
      )}
      {profile && !isOwnView ? (
        <ModerationSheet
          visible={moreOpen}
          onDismiss={() => setMoreOpen(false)}
          onDone={() => router.back()}
          accessToken={accessToken}
          peerId={profile.id}
          handle={profile.handle}
          userJerseyId={null}
        />
      ) : null}
    </Screen>
  );
}
