import type { CollectionJersey } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { fetchCollectionJerseys } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { useCaptureChooser } from "@/capture/capture-chooser";
import { type CaptureSource, startCaptureFromSource } from "@/capture/captureSourceFlow";
import { ActiveViewChip } from "@/collection/active-view-chip";
import { CollectionGrid } from "@/collection/collection-grid";
import { CollectionLoading } from "@/collection/collection-loading";
import { isUnreachable, retryWhileOffline } from "@/collection/collection-offline";
import {
  buildCollectionView,
  type CollectionSort,
  type CollectionView,
  crestFilters,
  samlingState,
  toListRows,
} from "@/collection/collection-view-model";
import {
  COLLECTION_VIEW_PREFS_DEFAULT,
  type CollectionLayout,
  type CollectionViewPrefs,
  readCollectionViewPrefs,
  storeCollectionViewPrefs,
} from "@/collection/collection-view-prefs";
import { CrestFilterBar } from "@/collection/crest-filter-bar";
import { DraftResumeRow } from "@/collection/draft-resume-row";
import { FilteredEmpty } from "@/collection/filtered-empty";
import { FirstArrivalSlot } from "@/collection/first-arrival-slot";
import { JerseyRail } from "@/collection/jersey-rail";
import { ViewSortSheet } from "@/collection/view-sort-sheet";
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
import { Banner, EmptyState, Inset, Screen, Text } from "@/ui";
import { gridColumns } from "@/ui/large-text";
import { useLargeText } from "@/ui/use-large-text";

export default function CollectionScreen() {
  return <PlacePagerScreen place="collection" />;
}

function CollectionHome() {
  const router = useRouter();
  const { firstSessionResult, firstSessionArrival, firstSessionSaved } = useLocalSearchParams<{
    firstSessionResult?: string;
    firstSessionSaved?: string;
    firstSessionArrival?: string;
  }>();
  const showResultCollectionCaption = firstSessionResult === "1";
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
  const [teamKey, setTeamKey] = useState<string | null>(null);
  const [viewSortOpen, setViewSortOpen] = useState(false);
  const [prefs, setPrefs] = useState<CollectionViewPrefs>(COLLECTION_VIEW_PREFS_DEFAULT);
  const hasInitialLoadRef = useRef(cachedCollection != null);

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
  const selectView = (view: CollectionView) => changePrefs({ ...prefs, view });
  const selectSort = (sort: CollectionSort) => changePrefs({ ...prefs, sort });
  const selectLayout = (layout: CollectionLayout) => changePrefs({ ...prefs, layout });

  const crests = useMemo(() => crestFilters(jerseys), [jerseys]);
  const collectionView = useMemo(
    () => buildCollectionView({ jerseys, teamKey, view: prefs.view, sort: prefs.sort }),
    [jerseys, teamKey, prefs.view, prefs.sort],
  );
  const columns = gridColumns(useLargeText().fontScale);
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
    router.push(`/(tabs)/collection/${jerseyId}`);
  };

  const startCapture = async () => {
    const granted = await requestPremiumAccess();
    if (granted) {
      captureChooser.open();
    }
  };

  const startCaptureFrom = async (source: CaptureSource) => {
    if (await requestPremiumAccess()) {
      startCaptureFromSource(source, { router });
    }
  };

  const showAll = () => {
    setTeamKey(null);
    selectView("all");
  };

  const retry = () => {
    setLoading(true);
    void loadAll();
  };

  const state = samlingState({ loading, loadFailed, jerseyCount: totalJerseyCount });
  const resultCaption = showResultCollectionCaption ? (
    <Inset x="lg" y="sm">
      <Text variant="body" color="contentSecondary">
        {copy.firstSession.resultCollection.budCaption}
      </Text>
    </Inset>
  ) : null;

  if (state === "loading") {
    return (
      <Screen>
        <CollectionHeader
          onAddPress={() => void startCapture()}
          layout={prefs.layout}
          onLayoutChange={selectLayout}
        />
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
        {resultCaption}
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
              body={copy.collection.empty.body}
              action={{
                label: copy.collection.empty.camera,
                onPress: () => void startCaptureFrom("camera"),
                testID: "collection-empty-camera",
              }}
              secondary={{
                label: copy.collection.empty.gallery,
                onPress: () => void startCaptureFrom("gallery"),
                testID: "collection-empty-gallery",
              }}
            />
          </Inset>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <CollectionHeader
        count={totalJerseyCount}
        onAddPress={() => void startCapture()}
        layout={prefs.layout}
        onLayoutChange={selectLayout}
      />
      {offline ? (
        <Banner
          testID="collection-offline"
          variant="offline"
          title={copy.collection.offline.title}
          message={copy.collection.offline.message}
        />
      ) : null}
      {resultCaption}
      {shouldShowProfilePrompt({
        jerseyCount: totalJerseyCount,
        state: profilePromptState,
      }) ? (
        <ProfilePrompt
          onOpen={() => router.push("/(tabs)/profile/edit")}
          onDismiss={dismissPrompt}
        />
      ) : null}
      <DraftResumeRow />
      {prefs.layout === "rail" ? (
        <JerseyRail
          jerseys={jerseys}
          accessToken={accessToken}
          bottomInset={tabBarPadding}
          onOpen={openJerseyDetail}
        />
      ) : (
        <>
          <CrestFilterBar
            crests={crests}
            selected={collectionView.teamKey}
            accessToken={accessToken}
            onSelect={setTeamKey}
            onViewControlPress={() => setViewSortOpen(true)}
          />
          {prefs.view === "all" ? null : (
            <ActiveViewChip
              label={copy.collection.views[prefs.view]}
              onClear={() => selectView("all")}
            />
          )}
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
          <ViewSortSheet
            visible={viewSortOpen}
            view={prefs.view}
            sort={prefs.sort}
            viewCounts={collectionView.viewCounts}
            onSelectView={selectView}
            onSelectSort={selectSort}
            onDismiss={() => setViewSortOpen(false)}
          />
        </>
      )}
    </Screen>
  );
}

registerPlaceHome("collection", CollectionHome);
