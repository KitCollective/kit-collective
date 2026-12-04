import type { CatalogPickerItem } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchClubSeasons } from "@/api/catalog";
import { fetchCollectionJerseys, resolvePhotoUrl } from "@/api/collection";
import {
  createWishlistEntry,
  fetchWishlistEntries,
  WishlistPremiumRequiredError,
} from "@/api/wishlist";
import { useAuth } from "@/auth/AuthProvider";
import { CollectionLoading } from "@/collection/collection-loading";
import { SidePageBody } from "@/collection/side-page";
import { buildSidePage, sideWish } from "@/collection/side-page-model";
import { loadSideSeasons, wishedSeasonIds } from "@/collection/side-seasons";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { upsertWishlistEntry } from "@/components/wishlist-sheet-logic";
import { copy } from "@/locales";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { useLoaded } from "@/profile/use-loaded";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Crest, DrillHeader, EmptyState, Inset, Screen } from "@/ui";

/**
 * Samling's side page (docs/design-system.md, Trøjerummet 5 → Revision 2026-12-03 · Samling 2.1,
 * C), pushed from a side chip. `sideKey` is the chip's key: the Club or NationalTeam id.
 */
export default function SidePageScreen() {
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { sideKey = "" } = useLocalSearchParams<{ sideKey: string }>();
  const { accessToken, requestPremiumAccess, closePaywall } = useAuth();
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  // Reloaded on every visit, so a jersey deleted on its page has left when back lands here.
  const load = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Signed out");
    }
    return (await fetchCollectionJerseys(accessToken)).jerseys;
  }, [accessToken]);
  const { state, reload } = useLoaded(load);
  const jerseys = state.status === "ready" ? state.value : null;
  const side = useMemo(
    () => (jerseys ? (buildSidePage({ jerseys, sideKey, seasons: null })?.side ?? null) : null),
    [jerseys, sideKey],
  );

  const [seasons, setSeasons] = useState<CatalogPickerItem[] | null>(null);
  const [wished, setWished] = useState<ReadonlySet<string>>(new Set());
  const sideId = side?.id ?? null;
  const sideKind = side?.kind ?? null;
  useEffect(() => {
    if (!accessToken || !sideId || !sideKind) {
      return;
    }
    let active = true;
    const ref = { kind: sideKind, id: sideId };
    void loadSideSeasons(ref, (id) => fetchClubSeasons(accessToken, id)).then(
      (list) => active && setSeasons(list),
    );
    const cached = readPlaceOverview("wishlist")?.entries;
    if (cached) {
      setWished(wishedSeasonIds(cached, ref));
    }
    void fetchWishlistEntries(accessToken).then(
      ({ entries }) => active && setWished(wishedSeasonIds(entries, ref)),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [accessToken, sideId, sideKind]);

  const page = jerseys
    ? buildSidePage({ jerseys, sideKey, seasons, wishedSeasonIds: wished })
    : null;
  const gone = jerseys !== null && page === null;

  // The side's last jersey was deleted (or the key is unknown): back to Samling.
  useEffect(() => {
    if (gone) {
      router.back();
    }
  }, [gone, router]);

  const wish = async (seasonId: string) => {
    if (!accessToken || !page?.side) {
      return;
    }
    setWished((current) => new Set(current).add(seasonId));
    try {
      const saved = await createWishlistEntry(accessToken, sideWish(page.side, seasonId));
      const cached = readPlaceOverview("wishlist");
      writePlaceOverview("wishlist", {
        entries: upsertWishlistEntry(cached?.entries ?? [], saved),
      });
    } catch (error) {
      setWished((current) => {
        const next = new Set(current);
        next.delete(seasonId);
        return next;
      });
      if (error instanceof WishlistPremiumRequiredError) {
        closePaywall();
        await requestPremiumAccess();
      }
    }
  };

  return (
    <Screen testID="collection-side-page">
      <DrillHeader
        title={page?.name ?? ""}
        backLabel={copy.collection.sidePage.back}
        backTestID="side-page-back"
        onBack={() => router.back()}
        mark={
          page ? (
            <Crest
              uri={page.markUrl ? resolvePhotoUrl(page.markUrl) : undefined}
              headers={headers}
              name={page.name}
              size="lg"
              plate
            />
          ) : undefined
        }
      />
      {state.status === "error" ? (
        <Inset y="xxl">
          <EmptyState
            title={copy.collection.error.title}
            body={copy.collection.error.body}
            action={{ label: copy.collection.error.retry, onPress: reload }}
          />
        </Inset>
      ) : page ? (
        <SidePageBody
          page={page}
          accessToken={accessToken}
          bottomInset={tabBarContentInset(insets.bottom)}
          onOpen={(jerseyId) => router.push(`/(tabs)/collection/${jerseyId}`)}
          onWish={(seasonId) => void wish(seasonId)}
        />
      ) : (
        <CollectionLoading />
      )}
    </Screen>
  );
}
