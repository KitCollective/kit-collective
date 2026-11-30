import type { CollectionDiscoverCatalogDrill } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback } from "react";
import { BiddingFetchError, fetchDiscoverCatalogDrill, fetchDiscoverJerseys } from "@/api/bidding";
import { resolvePhotoUrl } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { Crest, DrillHeader, Screen } from "@/ui";
import { drillHeading, drillTiles, kitWishOffer, wishFormHref } from "./browse-view-model";
import { JerseyGrid } from "./jersey-grid";
import { PageIdentity } from "./page-identity";
import { SEARCH_COPY } from "./search-copy";
import { SearchScroll } from "./search-section";
import { SearchFailureBanner, SearchLoading, SearchNotice } from "./search-states";
import { useSearchLoad } from "./use-search-load";
import { WishOfferCard } from "./wish-offer-card";

const FALLBACK_TITLES: Record<CollectionDiscoverCatalogDrill["kind"], string> = {
  club: "Klub",
  national_team: "Landshold",
  player: "Spiller",
  kit: "Kit",
};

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
  const fallback = params.label?.trim() ? params.label : FALLBACK_TITLES[kind];
  const heading = drillHeading(kind, drill, fallback, entityId);
  const offer = drill ? kitWishOffer(drill, value?.openIds ?? null) : null;
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  const wish = async () => {
    // Without Plus this opens the paywall Sheet and stays here.
    if (offer && (await requestPremiumAccess())) {
      router.push(wishFormHref(offer.facets));
    }
  };

  return (
    <Screen testID={`catalog-drill-${kind}`}>
      <DrillHeader title="" backLabel={SEARCH_COPY.back} onBack={() => router.back()} />
      {loading ? (
        <SearchLoading />
      ) : failure ? (
        <SearchFailureBanner failure={failure} onRetry={reload} title="Siden kunne ikke hentes" />
      ) : !drill ? (
        <SearchNotice title="Ikke fundet" body="Denne katalogside findes ikke." />
      ) : (
        <SearchScroll bottomInset={contentPaddingBottom}>
          <PageIdentity
            testID="catalog-drill-identity"
            leading={
              heading.crest ? (
                <Crest
                  uri={resolvePhotoUrl(heading.crest.path)}
                  headers={headers}
                  name={heading.crest.name}
                  size="xl"
                  plate
                />
              ) : undefined
            }
            title={heading.title}
            caption={heading.caption}
            season={heading.season}
          />
          {offer ? <WishOfferCard body={offer.body} onWish={() => void wish()} /> : null}
          {drill.jerseys.length === 0 ? (
            offer ? null : (
              <SearchNotice
                title="Ingen trøjer"
                body="Ingen synlige trøjer matcher denne katalogside."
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
