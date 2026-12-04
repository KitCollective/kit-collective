import type { CollectionJersey } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { fetchCollectionJerseys } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { useCaptureChooser } from "@/capture/capture-chooser";
import { type CollectionFilters, NO_COLLECTION_FILTERS } from "@/collection/collection-filter";
import { CollectionGrid } from "@/collection/collection-grid";
import { CollectionLoading } from "@/collection/collection-loading";
import { isUnreachable, retryWhileOffline } from "@/collection/collection-offline";
import { CollectionOfflinePill } from "@/collection/collection-offline-pill";
import { CollectionToolRow } from "@/collection/collection-tool-row";
import {
  buildCollectionView,
  type CollectionSort,
  collectionSummary,
  matchesSearch,
  samlingState,
  sideChips,
  toListRows,
} from "@/collection/collection-view-model";
import {
  COLLECTION_VIEW_PREFS_DEFAULT,
  type CollectionLayout,
  type CollectionViewPrefs,
  readCollectionViewPrefs,
  storeCollectionViewPrefs,
} from "@/collection/collection-view-prefs";
import { DraftResumeRow } from "@/collection/draft-resume-row";
import { FilteredEmpty } from "@/collection/filtered-empty";
import { FirstArrivalSlot } from "@/collection/first-arrival-slot";
import { JerseyRail } from "@/collection/jersey-rail";
import { useNewSinceHangUp } from "@/collection/new-since-hang-up-hook";
import { SideChips } from "@/collection/side-chip";
import { sidePageHref } from "@/collection/side-chip-model";
import { CollectionHeader } from "@/components/collection-header";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { copy } from "@/locales";
import { registerPlaceHome, useIsPlaceHomeLive } from "@/navigation/place-homes";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { PlacePagerScreen } from "@/navigation/place-pager-screen";
import { usePlaceOverview } from "@/navigation/use-place-overview";
import {
  dismissProfilePrompt,
  nextProfilePromptState,
  type ProfilePromptState,
  readProfilePromptState,
  shouldShowProfilePrompt,
  storeProfilePromptState,
} from "@/profile-prompt/dismissal";
import { ProfilePrompt } from "@/profile-prompt/profile-prompt";
import { securePromptStore } from "@/profile-prompt/secure-prompt-store";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { EmptyState, Inset, Screen } from "@/ui";
import { useGridColumns } from "@/ui/use-large-text";

export default function CollectionScreen() {
  return <PlacePagerScreen place="collection" />;
}

function CollectionHome() {
  const router = useRouter();
  const { firstSessionArrival, firstSessionSaved } = useLocalSearchParams<{
    firstSessionSaved?: string;
    firstSessionArrival?: string;
  }>();
  const savedInFirstSession = Number.parseInt(firstSessionSaved ?? "0", 10) || 0;
  const isFirstArrival = firstSessionArrival === "1";
  const { accessToken, requestPremiumAccess, user } = useAuth();
  const userId = user?.id ?? null;
  // True only after a live fetch of the collection succeeded: a failed fetch is not an empty one.
  const [collectionLoaded, setCollectionLoaded] = useState(false);
  const [profilePromptState, setProfilePromptState] = useState<ProfilePromptState | null>(null);
  const captureChooser = useCaptureChooser();
  const insets = useStableSafeAreaInsets();
  const tabBarPadding = tabBarContentInset(insets.bottom);
  const cachedCollection = usePlaceOverview("collection");
  const isLive = useIsPlaceHomeLive("collection");
  const [loading, setLoading] = useState(cachedCollection == null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const [jerseys, setJerseys] = useState<CollectionJersey[]>(cachedCollection?.allJerseys ?? []);
  const totalJerseyCount = jerseys.length;
  // The search is for this visit only; sort, filters and layout are remembered.
  const [query, setQuery] = useState("");
  const [prefs, setPrefs] = useState<CollectionViewPrefs>(COLLECTION_VIEW_PREFS_DEFAULT);
  const hasInitialLoadRef = useRef(cachedCollection != null);
  const { newIds, stepIntoSubPage } = useNewSinceHangUp(userId, isLive);

  useEffect(() => {
    if (!cachedCollection) {
      return;
    }
    setJerseys(cachedCollection.allJerseys);
    setLoading(false);
    hasInitialLoadRef.current = true;
  }, [cachedCollection]);

  const loadCollection = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    const response = await fetchCollectionJerseys(accessToken);
    setJerseys(response.jerseys);
    const previous = readPlaceOverview("collection");
    writePlaceOverview("collection", {
      jerseys: response.jerseys,
      allJerseys: response.jerseys,
      totalJerseyCount: response.jerseys.length,
      shortcuts: previous?.shortcuts ?? [],
    });
  }, [accessToken]);

  const loadAll = useCallback(async () => {
    try {
      await loadCollection();
      hasInitialLoadRef.current = true;
      setCollectionLoaded(true);
      setLoadFailed(false);
      setOffline(false);
    } catch (error) {
      setLoadFailed(true);
      setOffline(isUnreachable(error));
    } finally {
      setLoading(false);
    }
  }, [loadCollection]);

  useEffect(() => {
    if (accessToken && isLive) {
      void loadAll();
    }
  }, [accessToken, isLive, loadAll]);

  useEffect(() => {
    if (!offline || !isLive) {
      return;
    }
    return retryWhileOffline(() => void loadAll(), AppState);
  }, [offline, isLive, loadAll]);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let active = true;
    void readProfilePromptState(securePromptStore, userId).then((state) => {
      if (active) {
        setProfilePromptState(state);
      }
    });
    return () => {
      active = false;
    };
  }, [userId]);

  // Samling first seen empty waits for the first jersey; that save (or an arrival with the
  // jersey just saved) arms the prompt. A collection that already had jerseys is never armed.
  useEffect(() => {
    if (!userId || loading) {
      return;
    }
    const next = nextProfilePromptState({
      state: profilePromptState,
      jerseyCount: totalJerseyCount,
      collectionLoaded,
      savedInFirstSession,
    });
    if (!next) {
      return;
    }
    setProfilePromptState(next);
    void storeProfilePromptState(securePromptStore, userId, next);
  }, [
    userId,
    loading,
    profilePromptState,
    totalJerseyCount,
    collectionLoaded,
    savedInFirstSession,
  ]);

  // View and sort are remembered per account and restored when Samling opens.
  useEffect(() => {
    if (!userId) {
      return;
    }
    let active = true;
    void readCollectionViewPrefs(securePromptStore, userId).then((stored) => {
      if (active) {
        setPrefs(stored);
      }
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const changePrefs = (next: CollectionViewPrefs) => {
    setPrefs(next);
    if (userId) {
      void storeCollectionViewPrefs(securePromptStore, userId, next);
    }
  };
  const changeFilters = (filters: CollectionFilters) => changePrefs({ ...prefs, filters });
  const selectSort = (sort: CollectionSort) => changePrefs({ ...prefs, sort });
  const selectLayout = (layout: CollectionLayout) => changePrefs({ ...prefs, layout });

  const summary = useMemo(() => collectionSummary(jerseys), [jerseys]);
  const chips = useMemo(() => sideChips(jerseys), [jerseys]);
  const collectionView = useMemo(
    () => buildCollectionView({ jerseys, query, filters: prefs.filters, sort: prefs.sort, newIds }),
    [jerseys, query, prefs.filters, prefs.sort, newIds],
  );
  // The rail keeps its own grouping; only the search narrows it.
  const railJerseys = useMemo(
    () => jerseys.filter((jersey) => matchesSearch(jersey, query)),
    [jerseys, query],
  );
  const columns = useGridColumns();
  const listRows = useMemo(
    () => toListRows(collectionView.groups, columns),
    [collectionView.groups, columns],
  );

  const dismissPrompt = () => {
    setProfilePromptState("dismissed");
    if (userId) {
      void dismissProfilePrompt(securePromptStore, userId);
    }
  };

  const openJerseyDetail = (jerseyId: string) => {
    stepIntoSubPage();
    router.push(`/(tabs)/collection/${jerseyId}`);
  };

  const startCapture = async () => {
    const granted = await requestPremiumAccess();
    if (granted) {
      captureChooser.open();
    }
  };

  const openSide = (sideKey: string) => {
    stepIntoSubPage();
    router.push(sidePageHref(sideKey));
  };

  const showAll = () => {
    setQuery("");
    changePrefs({ ...prefs, filters: NO_COLLECTION_FILTERS });
  };

  const retry = () => {
    setLoading(true);
    void loadAll();
  };

  const state = samlingState({ loading, loadFailed, jerseyCount: totalJerseyCount });

  if (state === "loading") {
    return (
      <Screen>
        <CollectionHeader onAddPress={() => void startCapture()} />
        <CollectionLoading />
      </Screen>
    );
  }

  if (state === "error") {
    return (
      <Screen>
        <CollectionHeader />
        <DraftResumeRow />
        <Inset y="xxl">
          <EmptyState
            testID="collection-error"
            title={copy.collection.error.title}
            body={copy.collection.error.body}
            action={{
              label: copy.collection.error.retry,
              onPress: retry,
              testID: "collection-retry",
            }}
          />
        </Inset>
      </Screen>
    );
  }

  if (state === "empty") {
    return (
      <Screen>
        <CollectionHeader onAddPress={isFirstArrival ? () => void startCapture() : undefined} />
        <DraftResumeRow />
        {isFirstArrival ? (
          <FirstArrivalSlot
            testID="collection-first-slot"
            label={copy.firstSession.firstArrival.slot}
            note={copy.firstSession.firstArrival.note}
            onPress={() => void startCapture()}
          />
        ) : (
          <Inset y="xxl">
            <EmptyState
              testID="collection-empty"
              title={copy.collection.empty.title}
              action={{
                label: copy.collection.empty.add,
                onPress: () => void startCapture(),
                testID: "collection-empty-add",
              }}
            />
          </Inset>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <CollectionHeader onAddPress={() => void startCapture()} summary={summary} />
      {offline ? <CollectionOfflinePill /> : null}
      {shouldShowProfilePrompt({
        jerseyCount: totalJerseyCount,
        state: profilePromptState,
      }) ? (
        <ProfilePrompt
          onOpen={() => router.push("/(tabs)/profile/edit")}
          onDismiss={dismissPrompt}
        />
      ) : null}
      {prefs.layout === "rail" ? (
        <>
          <CollectionToolRow
            query={query}
            onQueryChange={setQuery}
            layout={prefs.layout}
            onLayoutChange={selectLayout}
          />
          <DraftResumeRow />
          {railJerseys.length === 0 ? (
            <FilteredEmpty title={copy.collection.noResult.title(null)} onClear={showAll} />
          ) : (
            <JerseyRail
              jerseys={railJerseys}
              accessToken={accessToken}
              bottomInset={tabBarPadding}
              onOpen={openJerseyDetail}
            />
          )}
        </>
      ) : (
        <>
          <CollectionToolRow
            query={query}
            onQueryChange={setQuery}
            sort={prefs.sort}
            onSortChange={selectSort}
            layout={prefs.layout}
            onLayoutChange={selectLayout}
            filters={prefs.filters}
            onFiltersChange={changeFilters}
            filterBase={collectionView.beforeFilters}
          />
          <SideChips chips={chips} accessToken={accessToken} onOpenSide={openSide} />
          <DraftResumeRow />
          {collectionView.noResult ? (
            <FilteredEmpty title={collectionView.noResult.title} onClear={showAll} />
          ) : (
            <CollectionGrid
              rows={listRows}
              columns={columns}
              accessToken={accessToken}
              bottomInset={tabBarPadding}
              onOpen={openJerseyDetail}
            />
          )}
        </>
      )}
    </Screen>
  );
}

registerPlaceHome("collection", CollectionHome);
