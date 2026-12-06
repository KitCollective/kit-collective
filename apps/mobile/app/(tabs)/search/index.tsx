import type {
  CollectionDiscoverHome,
  CollectionDiscoverTypeahead,
  CollectionJersey,
} from "@kit/api-contract";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Fragment, useCallback, useEffect, useState } from "react";
import { fetchDiscoverHome, fetchDiscoverTypeahead } from "@/api/bidding";
import { fetchCollectionJerseys } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { registerPlaceHome, useIsPlaceHomeLive } from "@/navigation/place-homes";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { PlacePagerScreen } from "@/navigation/place-pager-screen";
import { usePlaceOverview } from "@/navigation/use-place-overview";
import { JerseyGrid } from "@/search/jersey-grid";
import { OpenForBidScreen } from "@/search/open-for-bid-screen";
import { SearchField } from "@/search/search-field";
import { SearchRows, SearchScroll, SearchSection } from "@/search/search-section";
import { SearchFailureBanner, SearchLoading, SearchNotice } from "@/search/search-states";
import {
  buildSearchHome,
  buildSearchTypeahead,
  type SearchFailure,
  searchBodyState,
  searchFailure,
} from "@/search/search-view-model";
import { TeamRow } from "@/search/team-row";
import { TypeaheadHitRow } from "@/search/typeahead-hit-row";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Inset, Screen, ScreenHeader } from "@/ui";

export default function SearchScreen() {
  const { shelf } = useLocalSearchParams<{ shelf?: string }>();
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();

  // Se alle on the Åbne for bud shelf: a pushed entry of this route, so back returns to the home.
  if (shelf === "open-for-bid") {
    // No Tab bar below the root: only the home indicator to clear.
    return <OpenForBidScreen bottomInset={Math.max(insets.bottom, theme.space.lg)} />;
  }
  return <PlacePagerScreen place="search" />;
}

function SearchHome() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const insets = useStableSafeAreaInsets();
  const tabBarPadding = tabBarContentInset(insets.bottom);
  const cachedSearch = usePlaceOverview("search");
  const isLive = useIsPlaceHomeLive("search");
  const [home, setHome] = useState<CollectionDiscoverHome | null>(cachedSearch?.home ?? null);
  const [ownJerseys, setOwnJerseys] = useState<CollectionJersey[]>(
    () => readPlaceOverview("collection")?.allJerseys ?? [],
  );
  const [typeahead, setTypeahead] = useState<CollectionDiscoverTypeahead | null>(null);
  const [loading, setLoading] = useState(cachedSearch == null);
  const [failure, setFailure] = useState<SearchFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [fieldFocused, setFieldFocused] = useState(false);
  const searching = query.trim().length > 0;

  useEffect(() => {
    if (cachedSearch && !query.trim()) {
      setHome(cachedSearch.home);
      setLoading(false);
    }
  }, [cachedSearch, query]);

  // Back from a jersey or from Privatlivsvalg: what was seen, or may be shown, has changed.
  useFocusEffect(useCallback(() => setAttempt((previous) => previous + 1), []));

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks for another go.
  useEffect(() => {
    if (!accessToken || !isLive) {
      return;
    }
    let active = true;
    const wanted = query.trim();
    setFailure(null);

    const timer = setTimeout(async () => {
      if (wanted || readPlaceOverview("search") == null) {
        setLoading(true);
      }
      try {
        if (wanted) {
          const hits = await fetchDiscoverTypeahead(accessToken, query);
          if (active) {
            setTypeahead(hits);
          }
          return;
        }
        const response = await fetchDiscoverHome(accessToken);
        if (active) {
          setHome(response);
          setTypeahead(null);
          writePlaceOverview("search", { home: response });
        }
      } catch (error) {
        if (active) {
          setTypeahead(null);
          setFailure(searchFailure(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [accessToken, isLive, query, attempt]);

  // My teams are the sides of my own jerseys. Søg still works if they cannot be fetched.
  useEffect(() => {
    if (!accessToken || !isLive) {
      return;
    }
    let active = true;
    fetchCollectionJerseys(accessToken)
      .then((response) => active && setOwnJerseys(response.jerseys))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [accessToken, isLive]);

  const { shelves } = buildSearchHome(home ?? {}, ownJerseys);
  const teams = shelves.find((shelf) => shelf.kind === "teams");
  const { hits, tiles, jerseyCount } = buildSearchTypeahead(typeahead ?? {});
  const state = searchBodyState({
    loading,
    failure,
    empty: searching ? hits.length === 0 && tiles.length === 0 : shelves.length === 0,
  });
  const open = (href: string) => router.push(href);
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const retry = () => setAttempt((previous) => previous + 1);
  const teamShelf = teams ? (
    <SearchSection title={teams.title} testID="magazine-shelf-teams">
      <TeamRow teams={teams.teams} headers={headers} onOpen={open} />
    </SearchSection>
  ) : null;

  return (
    <Screen testID="search-home">
      {/* In focus, and while there is a query, the field takes the top and the title goes away. */}
      {fieldFocused || searching ? null : <ScreenHeader title={copy.search.title} />}
      <Inset x="lg" y="sm">
        <SearchField
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery("")}
          onFocus={() => setFieldFocused(true)}
          onBlur={() => setFieldFocused(false)}
        />
      </Inset>
      {failure && state === "content" ? (
        <SearchFailureBanner failure={failure} onRetry={retry} />
      ) : null}
      {state === "loading" ? (
        <SearchLoading />
      ) : state === "offline" || state === "error" ? (
        <SearchFailureBanner failure={state} onRetry={retry} />
      ) : searching ? (
        state === "empty" ? (
          <SearchScroll testID="typeahead-empty" bottomInset={tabBarPadding}>
            <SearchNotice
              title={copy.search.noResultsTitle}
              action={{
                label: copy.search.clear,
                onPress: () => setQuery(""),
                testID: "typeahead-empty-clear",
              }}
            />
            {teamShelf}
          </SearchScroll>
        ) : (
          <SearchScroll testID="search-typeahead" bottomInset={tabBarPadding}>
            {hits.length > 0 ? (
              <SearchRows testID="typeahead-list">
                {hits.map((hit) => (
                  <TypeaheadHitRow
                    key={hit.key}
                    testID={`typeahead-hit-${hit.key}`}
                    name={hit.name}
                    caption={hit.caption}
                    accessibilityLabel={hit.accessibilityLabel}
                    leading={hit.leading}
                    accessToken={accessToken}
                    onPress={() => router.push(hit.href)}
                  />
                ))}
              </SearchRows>
            ) : null}
            {tiles.length > 0 ? (
              <SearchSection
                title={copy.search.jerseys}
                count={jerseyCount}
                countTestID="typeahead-jerseys-count"
                testID="typeahead-jerseys"
              >
                <JerseyGrid tiles={tiles} accessToken={accessToken} onOpen={open} />
              </SearchSection>
            ) : null}
          </SearchScroll>
        )
      ) : state === "empty" ? (
        <SearchNotice title={copy.search.emptyTitle} />
      ) : (
        <SearchScroll bottomInset={tabBarPadding}>
          {shelves.map((shelf) => {
            switch (shelf.kind) {
              case "teams":
                return <Fragment key={shelf.kind}>{teamShelf}</Fragment>;
              case "open-for-bid":
                return (
                  <SearchSection
                    key={shelf.kind}
                    title={copy.search.openForBid}
                    testID="magazine-shelf-open-for-bid"
                    action={{
                      label: copy.search.seeAll,
                      testID: "search-see-all",
                      onPress: () => router.push(shelf.seeAllHref),
                    }}
                  >
                    <JerseyGrid tiles={shelf.tiles} accessToken={accessToken} onOpen={open} />
                  </SearchSection>
                );
              case "recently-seen":
                return (
                  <SearchSection
                    key={shelf.kind}
                    title={copy.search.recentlySeen}
                    testID="magazine-shelf-recently-seen"
                  >
                    <JerseyGrid tiles={shelf.tiles} accessToken={accessToken} onOpen={open} />
                  </SearchSection>
                );
              case "collectors":
                return (
                  <SearchSection
                    key={shelf.kind}
                    title={copy.search.collectors}
                    testID="magazine-shelf-collectors"
                  >
                    <SearchRows>
                      {shelf.rows.map((row) => (
                        <TypeaheadHitRow
                          key={row.handle}
                          testID={`search-collector-${row.handle}`}
                          name={row.handle}
                          caption={row.caption}
                          accessibilityLabel={`${row.handle}, ${row.caption}`}
                          leading={{
                            kind: "avatar",
                            handle: row.handle,
                            avatarUrl: row.avatarUrl,
                          }}
                          accessToken={accessToken}
                          onPress={() => router.push(row.href)}
                        />
                      ))}
                    </SearchRows>
                  </SearchSection>
                );
              default:
                return null;
            }
          })}
        </SearchScroll>
      )}
    </Screen>
  );
}

registerPlaceHome("search", SearchHome);
