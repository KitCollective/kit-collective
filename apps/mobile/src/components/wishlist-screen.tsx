import type { WishlistEntry } from "@kit/api-contract";
import { type Href, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { deleteWishlistEntry, fetchWishlistEntries } from "@/api/wishlist";
import { useAuth } from "@/auth/AuthProvider";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { copy } from "@/locales";
import { useIsPlaceHomeLive } from "@/navigation/place-homes";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { usePlaceOverview } from "@/navigation/use-place-overview";
import { resolveSellPage, resolveWishlistPage } from "@/premium/plus-view-model";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { EmptyState, Screen, ScreenHeader } from "@/ui";
import { foundMomentKey } from "@/wishlist/found-moment";
import { WishDeleteSheet } from "@/wishlist/wish-delete-sheet";
import { WishMatch } from "@/wishlist/wish-match";
import { WishMoreSheet } from "@/wishlist/wish-more-sheet";
import { WishRow } from "@/wishlist/wish-row";
import { useWishlistBadge } from "@/wishlist/wishlist-badge";
import {
  WishLapsedNotice,
  WishlistEmptyBody,
  WishlistList,
  WishlistLoading,
  WishSectionHeading,
} from "@/wishlist/wishlist-list";
import { WishlistSellPage } from "@/wishlist/wishlist-sell-page";
import { buildWishlistViewModel, type WishRowView } from "@/wishlist/wishlist-view-model";
import {
  resolveWishlistEmptyActionLabel,
  resolveWishlistEmptyTitle,
  resolveWishlistSheetTitle,
  wishFormHref,
} from "./wishlist-sheet-logic";

export function WishlistScreen() {
  const router = useRouter();
  const { refreshUnseenCount } = useWishlistBadge();
  const insets = useStableSafeAreaInsets();
  const { accessToken, requestPremiumAccess, plus } = useAuth();
  const page = resolveWishlistPage(plus.accessState);

  const cachedWishlist = usePlaceOverview("wishlist");
  const isLive = useIsPlaceHomeLive("wishlist");
  const [deletingWish, setDeletingWish] = useState<WishRowView | null>(null);
  const [moreWish, setMoreWish] = useState<WishRowView | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const pendingMoreAction = useRef<"edit" | "delete" | null>(null);
  const [entries, setEntries] = useState<WishlistEntry[]>(cachedWishlist?.entries ?? []);
  const [loading, setLoading] = useState(cachedWishlist == null);
  const viewModel = useMemo(
    () => buildWishlistViewModel(entries, page === "lapsed" ? "lapsed" : "list"),
    [entries, page],
  );

  useEffect(() => {
    if (!cachedWishlist) {
      return;
    }
    setEntries(cachedWishlist.entries);
    setLoading(false);
  }, [cachedWishlist]);

  const loadEntries = useCallback(async () => {
    if (!accessToken) {
      setEntries([]);
      return;
    }

    if (!readPlaceOverview("wishlist")) {
      setLoading(true);
    }
    try {
      const response = await fetchWishlistEntries(accessToken);
      setEntries(response.entries);
      writePlaceOverview("wishlist", { entries: response.entries });
      // Reading the list marked its Matches seen on the server; the tab badge follows.
      void refreshUnseenCount();
    } finally {
      setLoading(false);
    }
  }, [accessToken, refreshUnseenCount]);

  useEffect(() => {
    if (!isLive || page === "sell") {
      return;
    }
    void loadEntries();
  }, [isLive, page, loadEntries]);

  const loadPlusTerms = plus.loadTerms;
  useEffect(() => {
    if (page === "sell") {
      loadPlusTerms();
    }
  }, [page, loadPlusTerms]);

  const openForm = async (entryId?: string) => {
    const granted = await requestPremiumAccess();
    if (granted) {
      router.push(wishFormHref(entryId));
    }
  };

  const handleDelete = async (entryId: string) => {
    if (!accessToken) {
      return;
    }

    await deleteWishlistEntry(accessToken, entryId);
    await loadEntries();
  };

  const confirmDelete = () => {
    if (!deletingWish) {
      return;
    }

    setDeletingWish(null);
    void handleDelete(deletingWish.id);
  };

  const openMore = (wish: WishRowView) => {
    pendingMoreAction.current = null;
    setMoreWish(wish);
    setMoreOpen(true);
  };

  // iOS cannot present a Modal over one that is still leaving, so the choice waits for More to hide.
  const runPendingMoreAction = () => {
    const next = pendingMoreAction.current;
    pendingMoreAction.current = null;
    if (!moreWish) {
      return;
    }
    if (next === "edit") {
      void openForm(moreWish.id);
    } else if (next === "delete") {
      setDeletingWish(moreWish);
    }
  };

  const chooseMoreAction = (action: "edit" | "delete") => {
    pendingMoreAction.current = action;
    setMoreOpen(false);
    if (Platform.OS !== "ios") {
      runPendingMoreAction();
    }
  };

  const openRoute = (route: string) => {
    // SAFETY: the view-model builds `/search/…` paths, typed Expo Router Hrefs.
    router.push(route as Href);
  };

  const photoSource = (thumbUrl: string | null) =>
    thumbUrl
      ? {
          uri: resolvePhotoUrl(thumbUrl),
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        }
      : null;

  if (page === "sell") {
    return (
      <WishlistSellPage
        sell={resolveSellPage(plus.accessState, plus.offer, plus.monthPrice)}
        priceLoading={plus.priceLoading}
        onPressPlus={() => void plus.openPaywall()}
      />
    );
  }

  const { lapsedCard, canAdd, rowAction, found, searching, searchingHeading } = viewModel;
  const bottomInset = tabBarContentInset(insets.bottom);
  const lapsedNotice = lapsedCard ? (
    <WishLapsedNotice card={lapsedCard} onContinue={() => void plus.openPaywall()} />
  ) : null;

  return (
    <Screen>
      <ScreenHeader
        title={resolveWishlistSheetTitle("list")}
        action={
          canAdd
            ? {
                icon: "add",
                label: copy.wishlist.add,
                testID: "wishlist-add",
                onPress: () => void openForm(),
              }
            : undefined
        }
      />
      {loading ? (
        <WishlistLoading />
      ) : viewModel.page === "empty" ? (
        <WishlistList bottomInset={bottomInset}>
          <WishlistEmptyBody
            notice={lapsedNotice}
            title={canAdd ? null : resolveWishlistEmptyTitle()}
          >
            {canAdd ? (
              <EmptyState
                title={resolveWishlistEmptyTitle()}
                action={{
                  label: resolveWishlistEmptyActionLabel(),
                  testID: "wishlist-empty-add",
                  onPress: () => void openForm(),
                }}
              />
            ) : null}
          </WishlistEmptyBody>
        </WishlistList>
      ) : (
        <WishlistList bottomInset={bottomInset}>
          {lapsedNotice}
          {found.map((wish, index) => (
            <WishMatch
              key={foundMomentKey(wish.id, wish.match.jerseyId)}
              wish={wish}
              primary={index === 0}
              onScreen={isLive}
              photoSource={photoSource}
              onOpen={openRoute}
              onBid={() => openRoute(wish.bidRoute)}
              onMore={() => openMore(wish)}
            />
          ))}
          {searchingHeading ? <WishSectionHeading title={searchingHeading} /> : null}
          {searching.map((row) => (
            <WishRow
              key={row.id}
              row={row}
              action={rowAction}
              onMore={() => openMore(row)}
              onDelete={() => setDeletingWish(row)}
            />
          ))}
        </WishlistList>
      )}

      <WishMoreSheet
        visible={moreOpen}
        wish={moreWish}
        onDismiss={() => {
          pendingMoreAction.current = null;
          setMoreOpen(false);
        }}
        onModalHide={runPendingMoreAction}
        onEdit={() => chooseMoreAction("edit")}
        onDelete={() => chooseMoreAction("delete")}
      />

      <WishDeleteSheet
        wish={deletingWish}
        onConfirm={confirmDelete}
        onDismiss={() => setDeletingWish(null)}
      />
    </Screen>
  );
}
