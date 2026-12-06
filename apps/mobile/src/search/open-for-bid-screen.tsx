import { useRouter } from "expo-router";
import { useCallback } from "react";
import { fetchDiscoverJerseys } from "@/api/bidding";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { DrillHeader, Screen } from "@/ui";
import { JerseyGrid } from "./jersey-grid";
import { SearchScroll } from "./search-section";
import { SearchFailureBanner, SearchLoading, SearchNotice } from "./search-states";
import { buildSearchTile, searchBodyState } from "./search-view-model";
import { useSearchLoad } from "./use-search-load";

/** Se alle on the Søg home's Åbne for bud shelf: every jersey open for bid, two to a row. */
export function OpenForBidScreen({ bottomInset }: { bottomInset: number }) {
  const router = useRouter();
  const { accessToken } = useAuth();
  const load = useCallback(async () => {
    const response = await fetchDiscoverJerseys(accessToken ?? "");
    return response.jerseys.map(buildSearchTile);
  }, [accessToken]);
  const { value: tiles, loading, failure, reload } = useSearchLoad(load, Boolean(accessToken));
  const state = searchBodyState({ loading, failure, empty: !tiles?.length });

  return (
    <Screen testID="open-for-bid-list">
      <DrillHeader
        title={copy.search.openForBid}
        backLabel={copy.search.back}
        onBack={() => router.back()}
      />
      {state === "loading" ? (
        <SearchLoading />
      ) : state === "offline" || state === "error" ? (
        <SearchFailureBanner failure={state} onRetry={reload} />
      ) : state === "empty" ? (
        <SearchNotice
          title={copy.search.noOpenForBidTitle}
          action={{
            label: copy.search.back,
            onPress: () => router.back(),
            testID: "open-for-bid-empty-back",
          }}
        />
      ) : (
        <SearchScroll bottomInset={bottomInset}>
          <JerseyGrid
            tiles={tiles ?? []}
            accessToken={accessToken}
            onOpen={(href) => router.push(href)}
          />
        </SearchScroll>
      )}
    </Screen>
  );
}
