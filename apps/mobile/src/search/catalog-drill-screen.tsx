import type { CollectionDiscoverCatalogDrill } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback } from "react";
import { BiddingFetchError, fetchDiscoverCatalogDrill, fetchDiscoverJerseys } from "@/api/bidding";
import { resolvePhotoUrl } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { Crest, DrillHeader, Screen } from "@/ui";
import { drillHeading, drillTiles, kitWishOffer, wishFormHref } from "./browse-view-model";
import { JerseyGrid } from "./jersey-grid";
import { SearchScroll } from "./search-section";
import { SearchFailureBanner, SearchLoading, SearchNotice } from "./search-states";
import { SidePageBody } from "./side-page";
import { buildSidePage } from "./side-page-view-model";
import { useSearchLoad } from "./use-search-load";
import { WishOfferCard } from "./wish-offer-card";

/** The page of a club, national team, player or kit: what it is, then its jerseys. */
export function CatalogDrillScreen({
  kind,
  contentPaddingBottom,
}: {
  kind: CollectionDiscoverCatalogDrill["kind"];
  contentPaddingBottom: number;
}) {
  const params = useLocalSearchParams<{
    clubId?: string;
    nationalTeamId?: string;
    playerId?: string;
    kitId?: string;
    label?: string;
  }>();
  const entityId =
    kind === "club"
      ? params.clubId
      : kind === "national_team"
        ? params.nationalTeamId
        : kind === "player"
          ? params.playerId
          : params.kitId;
  const router = useRouter();
  const { accessToken, requestPremiumAccess } = useAuth();

  const load = useCallback(async () => {
    const token = accessToken ?? "";
    try {
      const [drill, openIds] = await Promise.all([
        fetchDiscoverCatalogDrill(token, kind, entityId ?? ""),
        // Which jerseys are open for bid. Only the kit page asks; unknown means no wish offer.
        kind === "kit"
          ? fetchDiscoverJerseys(token)
              .then((open) => new Set(open.jerseys.map((jersey) => jersey.id)))
              .catch(() => null)
          : null,
      ]);
      return { drill, openIds };
    } catch (caught) {
      if (caught instanceof BiddingFetchError && caught.status === 404) {
        return { drill: null, openIds: null };
      }
      throw caught;
    }
  }, [accessToken, entityId, kind]);
  const { value, loading, failure, reload } = useSearchLoad(load, Boolean(accessToken && entityId));

  const drill = value?.drill ?? null;
  const fallback = params.label?.trim() ? params.label : copy.search.drill.fallbackTitles[kind];
  const heading = drillHeading(kind, drill, fallback, entityId);
  const offer = drill ? kitWishOffer(drill, value?.openIds ?? null) : null;
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const isSide = drill?.kind === "club" || drill?.kind === "national_team";
  // One line under the name: the side's count line, or the kit's type and season.
  const caption =
    drill && isSide
      ? buildSidePage(drill).countLine
      : [heading.caption, heading.season].filter(Boolean).join(", ") || null;

  const wish = async (href: Parameters<typeof router.push>[0]) => {
    // Without Plus this opens the paywall Sheet and stays here.
    if (await requestPremiumAccess()) {
      router.push(href);
    }
  };

  return (
    <Screen testID={`catalog-drill-${kind}`}>
      <DrillHeader
        testID="catalog-drill-identity"
        title={heading.title}
        caption={loading ? null : caption}
        captionTestID={isSide ? "side-page-count" : undefined}
        mark={
          heading.crest ? (
            <Crest
              uri={resolvePhotoUrl(heading.crest.path)}
              headers={headers}
              name={heading.crest.name}
              size="lg"
              plate
            />
          ) : undefined
        }
        backLabel={copy.search.back}
        onBack={() => router.back()}
      />
      {loading ? (
        <SearchLoading />
      ) : failure ? (
        <SearchFailureBanner
          failure={failure}
          onRetry={reload}
          title={copy.search.drill.failedTitle}
        />
      ) : !drill ? (
        <SearchNotice
          title={copy.search.drill.notFound}
          action={{
            label: copy.search.back,
            onPress: () => router.back(),
            testID: "catalog-drill-not-found-back",
          }}
        />
      ) : drill.kind === "club" || drill.kind === "national_team" ? (
        <SearchScroll bottomInset={contentPaddingBottom}>
          <SidePageBody
            // The chosen season belongs to this side.
            key={drill.id}
            drill={drill}
            accessToken={accessToken}
            onOpen={(href) => router.push(href)}
            onWish={(href) => void wish(href)}
          />
        </SearchScroll>
      ) : (
        <SearchScroll bottomInset={contentPaddingBottom}>
          {offer ? (
            <WishOfferCard body={offer.body} onWish={() => void wish(wishFormHref(offer.facets))} />
          ) : null}
          {drill.jerseys.length === 0 ? (
            offer ? null : (
              <SearchNotice
                title={copy.search.drill.noJerseysTitle}
                body={copy.search.drill.noJerseysBody}
              />
            )
          ) : (
            <JerseyGrid
              tiles={drillTiles(kind, drill.jerseys)}
              accessToken={accessToken}
              onOpen={(href) => router.push(href)}
            />
          )}
        </SearchScroll>
      )}
    </Screen>
  );
}
