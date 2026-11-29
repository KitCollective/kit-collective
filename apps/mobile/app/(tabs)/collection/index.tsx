import type { CollectionJersey, CollectionShortcut } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CollectionFetchError, fetchCollectionJerseys } from "@/api/collection";
import { fetchCollectionShortcuts } from "@/api/shortcuts";
import { useAuth } from "@/auth/AuthProvider";
import { useCaptureChooser } from "@/capture/capture-chooser";
import { type CaptureSource, startCaptureFromSource } from "@/capture/captureSourceFlow";
import { CollectionFactsBlock } from "@/collection/collection-facts";
import { CollectionGrid } from "@/collection/collection-grid";
import { CollectionLoading } from "@/collection/collection-loading";
import {
  buildCollectionView,
  type CollectionSort,
  type CollectionView,
  samlingState,
  toListRows,
} from "@/collection/collection-view-model";
import {
  COLLECTION_VIEW_PREFS_DEFAULT,
  type CollectionViewPrefs,
  readCollectionViewPrefs,
  storeCollectionViewPrefs,
} from "@/collection/collection-view-prefs";
import { FirstArrivalSlot } from "@/collection/first-arrival-slot";
import { SAMLING_EMPTY, SAMLING_ERROR } from "@/collection/samling-copy";
import { ViewSortSheet } from "@/collection/view-sort-sheet";
import { CollectionHeader } from "@/components/collection-header";
import { ShortcutsSheet } from "@/components/genveje-sheet";
import { shouldFallbackToAlleOnFetchError } from "@/components/genveje-sheet-logic";
import { ParkedSessionRow } from "@/components/parked-session-row";
import { ShortcutChipRow } from "@/components/shortcut-chip-row";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { FIRST_ARRIVAL_NOTE, FIRST_ARRIVAL_SLOT_LABEL } from "@/first-session/first-arrival-copy";
import { RESULT_COLLECTION_BUD_CAPTION } from "@/first-session/jersey-details-copy";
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
import { EmptyState, Inset, Screen, Text } from "@/ui";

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
  const [jerseys, setJerseys] = useState<CollectionJersey[]>(cachedCollection?.jerseys ?? []);
  const [allJerseys, setAllJerseys] = useState<CollectionJersey[]>(
    cachedCollection?.allJerseys ?? [],
  );
  const [totalJerseyCount, setTotalJerseyCount] = useState(cachedCollection?.totalJerseyCount ?? 0);
  const [shortcuts, setShortcuts] = useState<CollectionShortcut[]>(
    cachedCollection?.shortcuts ?? [],
  );
  const [selectedShortcutId, setSelectedShortcutId] = useState<string | null>(null);
  const [genvejeOpen, setGenvejeOpen] = useState(false);
  const [viewSortOpen, setViewSortOpen] = useState(false);
  const [prefs, setPrefs] = useState<CollectionViewPrefs>(COLLECTION_VIEW_PREFS_DEFAULT);
  const hasInitialLoadRef = useRef(cachedCollection != null);

  useEffect(() => {
    if (!cachedCollection || selectedShortcutId != null) {
      return;
    }
    setJerseys(cachedCollection.jerseys);
    setAllJerseys(cachedCollection.allJerseys);
    setTotalJerseyCount(cachedCollection.totalJerseyCount);
    setShortcuts(cachedCollection.shortcuts);
    setLoading(false);
    hasInitialLoadRef.current = true;
  }, [cachedCollection, selectedShortcutId]);

  const loadCollection = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    try {
      const response = await fetchCollectionJerseys(accessToken, selectedShortcutId);
      setJerseys(response.jerseys);

      if (selectedShortcutId === null) {
        setTotalJerseyCount(response.jerseys.length);
        const previous = readPlaceOverview("collection");
        writePlaceOverview("collection", {
          jerseys: response.jerseys,
          allJerseys: previous?.allJerseys ?? response.jerseys,
          totalJerseyCount: response.jerseys.length,
          shortcuts: previous?.shortcuts ?? [],
        });
      }
    } catch (error) {
      if (
        error instanceof CollectionFetchError &&
        shouldFallbackToAlleOnFetchError(error.status, selectedShortcutId)
      ) {
        setSelectedShortcutId(null);
        return;
      }

      throw error;
    }
  }, [accessToken, selectedShortcutId]);

  const loadTotalCount = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    const response = await fetchCollectionJerseys(accessToken, null);
    setTotalJerseyCount(response.jerseys.length);
    setAllJerseys(response.jerseys);
    const previous = readPlaceOverview("collection");
    writePlaceOverview("collection", {
      jerseys: previous?.jerseys ?? response.jerseys,
      allJerseys: response.jerseys,
      totalJerseyCount: response.jerseys.length,
      shortcuts: previous?.shortcuts ?? [],
    });
  }, [accessToken]);

  const loadShortcuts = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    const response = await fetchCollectionShortcuts(accessToken);
    setShortcuts(response.shortcuts);
    const previous = readPlaceOverview("collection");
    if (previous) {
      writePlaceOverview("collection", {
        ...previous,
        shortcuts: response.shortcuts,
      });
    }
  }, [accessToken]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadCollection(), loadShortcuts(), loadTotalCount()]);
  }, [loadCollection, loadShortcuts, loadTotalCount]);

  const loadAll = useCallback(async () => {
    try {
      await refreshAll();
      hasInitialLoadRef.current = true;
      setCollectionLoaded(true);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [refreshAll]);

  useEffect(() => {
    if (accessToken && isLive) {
      void loadAll();
    }
  }, [accessToken, isLive, loadAll]);

  useEffect(() => {
    if (!accessToken || !isLive || !hasInitialLoadRef.current) {
      return;
    }

    void loadCollection();
  }, [accessToken, isLive, loadCollection]);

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

  const collectionView = useMemo(
    () => buildCollectionView({ allJerseys, jerseys, view: prefs.view, sort: prefs.sort }),
    [allJerseys, jerseys, prefs.view, prefs.sort],
  );
  const listRows = useMemo(() => toListRows(collectionView.groups), [collectionView.groups]);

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

  const retry = () => {
    setLoading(true);
    void loadAll();
  };

  const state = samlingState({ loading, loadFailed, jerseyCount: totalJerseyCount });
  const resultCaption = showResultCollectionCaption ? (
    <Inset x="lg" y="sm">
      <Text variant="body" color="contentSecondary">
        {RESULT_COLLECTION_BUD_CAPTION}
      </Text>
    </Inset>
  ) : null;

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
        <ParkedSessionRow />
        <Inset y="xxl">
          <EmptyState
            testID="collection-error"
            title={SAMLING_ERROR.title}
            body={SAMLING_ERROR.body}
            action={{ label: SAMLING_ERROR.retry, onPress: retry, testID: "collection-retry" }}
          />
        </Inset>
      </Screen>
    );
  }

  if (state === "empty") {
    return (
      <Screen>
        <CollectionHeader onAddPress={isFirstArrival ? () => void startCapture() : undefined} />
        <ParkedSessionRow />
        {resultCaption}
        {isFirstArrival ? (
          <FirstArrivalSlot
            testID="collection-first-slot"
            label={FIRST_ARRIVAL_SLOT_LABEL}
            note={FIRST_ARRIVAL_NOTE}
            onPress={() => void startCapture()}
          />
        ) : (
          <Inset y="xxl">
            <EmptyState
              testID="collection-empty"
              title={SAMLING_EMPTY.title}
              body={SAMLING_EMPTY.body}
              action={{
                label: SAMLING_EMPTY.camera,
                onPress: () => void startCaptureFrom("camera"),
                testID: "collection-empty-camera",
              }}
              secondary={{
                label: SAMLING_EMPTY.gallery,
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
      <CollectionHeader count={totalJerseyCount} onAddPress={() => void startCapture()} />
      <CollectionFactsBlock facts={collectionView.facts} />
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
      <ParkedSessionRow />
      <ShortcutChipRow
        shortcuts={shortcuts}
        selectedShortcutId={selectedShortcutId}
        onSelectAlle={() => setSelectedShortcutId(null)}
        onSelectShortcut={(shortcutId) => setSelectedShortcutId(shortcutId)}
        onTilpasPress={() => setGenvejeOpen(true)}
        view={prefs.view}
        viewCount={collectionView.viewCounts[prefs.view]}
        onViewControlPress={() => setViewSortOpen(true)}
        onClearView={() => selectView("all")}
      />
      <CollectionGrid
        rows={listRows}
        accessToken={accessToken}
        bottomInset={tabBarPadding}
        onOpen={openJerseyDetail}
      />
      <ViewSortSheet
        visible={viewSortOpen}
        view={prefs.view}
        sort={prefs.sort}
        viewCounts={collectionView.viewCounts}
        onSelectView={selectView}
        onSelectSort={selectSort}
        onDismiss={() => setViewSortOpen(false)}
      />
      <ShortcutsSheet
        visible={genvejeOpen}
        accessToken={accessToken ?? ""}
        activeShortcutId={selectedShortcutId}
        ownerJerseys={allJerseys}
        onDismiss={() => setGenvejeOpen(false)}
        onShortcutDeleted={() => setSelectedShortcutId(null)}
        onShortcutSaved={() => setSelectedShortcutId(null)}
        onShortcutsChanged={() => {
          void refreshAll();
        }}
      />
    </Screen>
  );
}

registerPlaceHome("collection", CollectionHome);
