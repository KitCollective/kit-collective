import type { CollectionPeerJersey } from "@kit/api-contract";
import { type Href, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Alert } from "react-native";
import Toast from "react-native-toast-message";
import { BiddingFetchError, fetchPeerJersey } from "@/api/bidding";
import { resolvePhotoUrl } from "@/api/collection";
import { addFavorite, fetchFavorites, removeFavorite } from "@/api/favorites";
import { useAuth } from "@/auth/AuthProvider";
import { toastConfig } from "@/components/toast-config";
import { peerThreadHref, writeToPeerLabel } from "@/inbox/thread-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { peerJerseyDockState } from "@/search/bid-rules";
import { consumeBidSent } from "@/search/bid-sent-handoff";
import { bidSentToastConfig, showBidSentToast } from "@/search/bid-sent-toast";
import { ForeignJerseyFacts } from "@/search/foreign-jersey-facts";
import { ForeignJerseyOwnerRow } from "@/search/foreign-jersey-owner-row";
import { ForeignJerseyPhotos } from "@/search/foreign-jersey-photos";
import { buildForeignJerseyView } from "@/search/foreign-jersey-view-model";
import { ModerationSheet } from "@/search/moderation-sheet";
import { OwnBidRow } from "@/search/own-bid-row";
import { PageBlock, PageIdentity } from "@/search/page-identity";
import { MessageDockRow, SearchDock } from "@/search/search-dock";
import { SearchScroll } from "@/search/search-section";
import { SearchFailureBanner, SearchLoading } from "@/search/search-states";
import { type SearchFailure, searchFailure } from "@/search/search-view-model";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Button, Crest, PresentedHeader, Screen, Text } from "@/ui";

export default function ForeignJerseyDetailScreen() {
  const { jerseyId } = useLocalSearchParams<{ jerseyId: string }>();
  const router = useRouter();
  const { accessToken } = useAuth();
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<SearchFailure | null>(null);
  const [peerJersey, setPeerJersey] = useState<CollectionPeerJersey | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const loadPeerJersey = useCallback(async () => {
    if (!accessToken || !jerseyId) {
      return;
    }

    setFailure(null);
    try {
      const [response, favorites] = await Promise.all([
        fetchPeerJersey(accessToken, jerseyId),
        fetchFavorites(accessToken),
      ]);
      setPeerJersey(response);
      setIsFavorite(favorites.favorites.some((item) => item.userJerseyId === jerseyId));
    } catch (caught) {
      if (caught instanceof BiddingFetchError && caught.status === 404) {
        setPeerJersey(null);
      } else {
        // A later failure keeps the jersey that is already shown.
        setFailure(searchFailure(caught));
      }
    }
  }, [accessToken, jerseyId]);

  // Reload on every focus, so coming back from Send bud (or a thread) shows the own bid row. The
  // Toast is a one-shot handoff consumed here, not on every reload.
  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function run() {
        try {
          await loadPeerJersey();
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      }

      void run();
      const sentTo = jerseyId ? consumeBidSent(jerseyId) : null;
      if (sentTo) {
        showBidSentToast(sentTo);
      }

      return () => {
        active = false;
      };
    }, [loadPeerJersey, jerseyId]),
  );

  const handleToggleFavorite = async () => {
    if (!accessToken || !jerseyId || favoriteBusy) {
      return;
    }

    setFavoriteBusy(true);
    try {
      if (isFavorite) {
        await removeFavorite(accessToken, jerseyId);
        setIsFavorite(false);
      } else {
        await addFavorite(accessToken, { userJerseyId: jerseyId });
        setIsFavorite(true);
      }
    } catch {
      Alert.alert(copy.search.jersey.favoriteAlertTitle, copy.search.jersey.favoriteFailed);
    } finally {
      setFavoriteBusy(false);
    }
  };

  // This screen is a full-screen modal over the Søg tab: a push into the Indbakke tab alone opens
  // the thread behind it (hosted Device flow, KIT-291). Close the Søg stack first.
  const openThreadWithOwner = () => {
    if (!peerJersey) {
      return;
    }
    router.dismissAll();
    // SAFETY: the view-model builds only routes that exist under app/(tabs).
    router.push(peerThreadHref(peerJersey.ownerId, peerJersey.id) as Href);
  };

  const view = useMemo(
    () => (peerJersey ? buildForeignJerseyView(peerJersey) : null),
    [peerJersey],
  );
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  if (!peerJersey || !view) {
    return (
      <Screen testID={loading ? "foreign-jersey-loading" : "foreign-jersey-not-found"}>
        {/* A full-screen modal closes with a cross; not found is said on its row. */}
        <PresentedHeader
          title={loading || failure ? undefined : copy.search.notFoundTitle}
          onClose={() => router.back()}
          closeLabel={copy.ui.sheet.close}
          closeTestID="foreign-jersey-close"
        />
        {loading ? (
          <SearchLoading />
        ) : failure ? (
          <SearchFailureBanner
            failure={failure}
            title={copy.search.jersey.failedTitle}
            onRetry={() => {
              setLoading(true);
              void loadPeerJersey().finally(() => setLoading(false));
            }}
          />
        ) : (
          <PageBlock>
            <Text variant="body" color="contentSecondary">
              {copy.search.jersey.notFoundBody}
            </Text>
          </PageBlock>
        )}
      </Screen>
    );
  }

  const dockState = peerJerseyDockState({
    biddingEnabled: peerJersey.biddingEnabled,
    myPendingBid: peerJersey.myPendingBid,
  });
  const photos = peerJersey.photos.map((photo, index) => ({
    id: photo.id,
    source: { uri: resolvePhotoUrl(photo.photoUrl, "lightbox"), headers },
    accessibilityLabel: copy.search.jersey.photoLabel(
      view.title,
      index + 1,
      peerJersey.photos.length,
    ),
  }));

  return (
    <Screen testID="foreign-jersey-detail" safeTop={false}>
      <SearchScroll>
        <ForeignJerseyPhotos
          photos={photos}
          onBack={() => router.back()}
          onMore={() => setMoreOpen(true)}
          favorite={{ active: isFavorite, onPress: () => void handleToggleFavorite() }}
        />
        <PageIdentity
          testID="jersey-detail-title"
          captionTestID={view.hasPlayer ? "jersey-detail-player-row" : undefined}
          leading={
            <Crest
              uri={resolvePhotoUrl(view.crestPath)}
              headers={headers}
              name={view.title}
              size="xl"
              plate
            />
          }
          title={view.title}
          caption={view.caption}
          season={view.season}
        />
        <ForeignJerseyFacts facts={view.facts} />
        <ForeignJerseyOwnerRow
          owner={view.owner}
          // SAFETY: the view-model builds only routes that exist under app/(tabs).
          onPress={() => router.push(view.owner.href as Href)}
        />
      </SearchScroll>

      {dockState.kind === "send" ? (
        <SearchDock>
          <MessageDockRow
            testID="foreign-jersey-write"
            label={writeToPeerLabel(peerJersey.ownerHandle)}
            onMessage={openThreadWithOwner}
          >
            <Button
              label={copy.search.bid.send}
              testID="send-bid-open"
              onPress={() => router.push(`/(tabs)/search/send-bid/${jerseyId}`)}
            />
          </MessageDockRow>
        </SearchDock>
      ) : null}

      {dockState.kind === "message-only" ? (
        <SearchDock>
          <Button
            label={writeToPeerLabel(peerJersey.ownerHandle)}
            testID="foreign-jersey-write"
            variant="secondary"
            onPress={openThreadWithOwner}
          />
        </SearchDock>
      ) : null}

      {dockState.kind === "own-pending" ? (
        <SearchDock>
          <OwnBidRow
            amountDkk={dockState.amountDkk}
            onPress={() => {
              // This screen is a full-screen modal over the Søg tab: a push into the Indbakke tab
              // alone opens the thread behind it (hosted Device flow, KIT-291). Close the Søg
              // stack first.
              router.dismissAll();
              router.push(`/(tabs)/inbox/${dockState.conversationId}`);
            }}
          />
        </SearchDock>
      ) : null}

      {/*
        This screen is a full-screen modal on iOS, a native surface the root <Toast> cannot cover:
        the host lives here, like the (capture) group's. It carries the locked `toastConfig` too: Toast
        routes every show to the last mounted host, so an `error` Toast must keep its danger chrome.
        bottomOffset clears the dock.
        docs/design-system.md → Toast → Placement.
      */}
      <Toast
        config={{ ...toastConfig, ...bidSentToastConfig }}
        position="bottom"
        bottomOffset={Math.max(insets.bottom, theme.space.md) + theme.size.button + theme.space.xl}
      />

      <ModerationSheet
        visible={moreOpen}
        onDismiss={() => setMoreOpen(false)}
        onDone={() => router.back()}
        accessToken={accessToken}
        peerId={peerJersey.ownerId}
        handle={peerJersey.ownerHandle}
        userJerseyId={peerJersey.id}
        testIDPrefix="foreign-jersey"
      />
    </Screen>
  );
}
