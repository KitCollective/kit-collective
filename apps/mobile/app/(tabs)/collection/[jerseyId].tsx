import type { CollectionJersey, JerseyVisibility } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import Toast from "react-native-toast-message";
import { patchJerseyVisibility } from "@/api/bidding";
import { fetchClubSeasons, fetchSeasonPatches, searchCatalogPlayers } from "@/api/catalog";
import {
  addUserJerseyPhoto,
  deleteUserJersey,
  fetchCollectionJerseys,
  resolvePhotoUrl,
  updateJerseyStory,
  updateUserJersey,
} from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { expoGalleryPickerAdapter } from "@/capture/expoPickerAdapters";
import { captureQualityForRole, readPreparedPhotoBase64 } from "@/capture/photoBytes";
import { pickGalleryPhotos } from "@/capture/pickGalleryPhotos";
import { ClubPickerOverlay } from "@/components/club-picker-overlay";
import { formatThreadTime } from "@/components/thread-row";
import { FactsRow } from "@/jersey-detail/facts-row";
import { JerseyBidRow } from "@/jersey-detail/jersey-bid-row";
import { JerseyConditionSheet } from "@/jersey-detail/jersey-condition-sheet";
import { JerseyDeleteConfirmSheet, JerseyMoreSheet } from "@/jersey-detail/jersey-detail-sheets";
import {
  type BidRowTarget,
  buildJerseyDetailView,
  canAddJerseyPhoto,
  jerseyDeleteConfirmCopy,
  jerseyPhotoChoices,
  jerseyVisibilityOf,
  jerseyVisibilityView,
  type PhotoChoice,
  replaceJerseyInList,
} from "@/jersey-detail/jersey-detail-view-model";
import {
  applyJerseyEdit,
  type ClubChangeCopy,
  clubChangeCopy,
  type JerseyEdit,
  type JerseyEditOutcome,
  type JerseyFactKey,
} from "@/jersey-detail/jersey-edit";
import {
  JerseyClubChangeSheet,
  JerseyFactSheet,
  JerseySeasonSheet,
} from "@/jersey-detail/jersey-edit-sheets";
import { JerseyHeader } from "@/jersey-detail/jersey-header";
import { JerseyPage } from "@/jersey-detail/jersey-page";
import { JerseyPlayerPicker } from "@/jersey-detail/jersey-player-picker";
import { JerseyStoryQuote, SignatureCloseUp } from "@/jersey-detail/jersey-story";
import { JerseyStorySheet } from "@/jersey-detail/jersey-story-sheet";
import { createVisibilityChoices } from "@/jersey-detail/jersey-visibility";
import { loadOwnJersey } from "@/jersey-detail/own-jersey-load";
import { PhotoStrip } from "@/jersey-detail/photo-strip";
import { copy, getLocale } from "@/locales";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import {
  Banner,
  Divider,
  DrillHeader,
  EmptyState,
  Inset,
  ListRow,
  Screen,
  Skeleton,
  Stack,
  Text,
  VisibilityControl,
} from "@/ui";

type PendingMoreAction = PhotoChoice["role"] | "delete";

type Named = { id: string; label: string };
type Side = Named & { kind?: "club" | "national_team" };

/** The one edit surface that is open: a fact sheet, a picker, or a step of the club change. */
type EditSurface =
  | { kind: "fact"; key: JerseyFactKey }
  | { kind: "season" }
  | { kind: "player" }
  | { kind: "story" }
  | { kind: "club" }
  | {
      kind: "club-confirm";
      club: Side;
      seasons: Named[];
      copy: ClubChangeCopy;
      needsSeason: boolean;
    }
  | { kind: "club-season"; club: Side; seasons: Named[] };

// A close-up is prepared like any free photo; its role is what the Collector chose.
const PHOTO_PREPARE_ROLE = "other";

export default function JerseyDetailScreen() {
  const { jerseyId } = useLocalSearchParams<{ jerseyId: string }>();
  const router = useRouter();
  const { accessToken } = useAuth();
  const pendingMoreAction = useRef<PendingMoreAction | null>(null);
  // One edit at a time: two PATCHes of a whole-row update must never race.
  const busy = useRef(false);
  // iOS cannot present a Modal over one that is still leaving: the next surface waits for the
  // one that closed to report onModalHide.
  const surfaceRef = useRef<EditSurface | null>(null);
  const surfaceHiding = useRef(false);
  const nextSurface = useRef<EditSurface | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [jersey, setJersey] = useState<CollectionJersey | null>(null);
  const [visibility, setVisibility] = useState<JerseyVisibility>("visible");
  // What a saved or failed visibility choice does on this screen; read at the time it happens.
  const visibilityOutcome = useRef({
    saved: (_jersey: CollectionJersey, _change: { opened: boolean }) => {},
    failed: () => {},
  });
  const visibilityChoices = useMemo(
    () =>
      createVisibilityChoices({
        save: (to) => {
          if (!accessToken || !jerseyId) {
            return Promise.reject(new Error("Not signed in"));
          }
          return patchJerseyVisibility(accessToken, jerseyId, { visibility: to });
        },
        show: setVisibility,
        onSaved: (saved, change) => visibilityOutcome.current.saved(saved, change),
        onFailed: () => visibilityOutcome.current.failed(),
      }),
    [accessToken, jerseyId],
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [surface, setSurface] = useState<EditSurface | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [savingSigned, setSavingSigned] = useState(false);
  const [storyError, setStoryError] = useState<string | undefined>();

  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    if (accessToken && jerseyId) {
      const outcome = await loadOwnJersey(() => fetchCollectionJerseys(accessToken), jerseyId);
      if (seq !== loadSeq.current) {
        return;
      }
      const found = outcome.kind === "found" ? outcome.jersey : null;
      setLoadFailed(outcome.kind === "error");
      setJersey(found);
      if (found) {
        const step = jerseyVisibilityOf(found);
        setVisibility(step);
        visibilityChoices.loaded(step);
      }
    }
    setLoading(false);
  }, [accessToken, jerseyId, visibilityChoices]);

  useEffect(() => {
    void load();

    return () => {
      loadSeq.current += 1;
    };
  }, [load]);

  const retryLoad = () => {
    setLoading(true);
    void load();
  };

  // Samling's place-overview cache only refetches when the place goes live again: a jersey it
  // holds gets its new photo list, so the tile and the count there stay true.
  const syncCollectionCache = (updated: CollectionJersey) => {
    const previous = readPlaceOverview("collection");
    if (!previous) {
      return;
    }
    writePlaceOverview("collection", {
      ...previous,
      jerseys: replaceJerseyInList(previous.jerseys, updated),
      allJerseys: replaceJerseyInList(previous.allJerseys, updated),
    });
  };

  visibilityOutcome.current = {
    saved: (saved, change) => {
      setJersey(saved);
      // The lock disc on the Samling tile follows Privat.
      syncCollectionCache(saved);
      if (change.opened) {
        Toast.show({
          type: "kitNeutral",
          position: "bottom",
          text1: copy.jerseyDetail.visibility.openedMessage,
        });
      }
    },
    failed: () => {
      Toast.show({
        type: "kitError",
        position: "bottom",
        text1: copy.jerseyDetail.visibility.saveFailed,
      });
    },
  };

  const toggleSigned = async (nextValue: boolean) => {
    if (!accessToken || !jersey) {
      return;
    }
    const jerseyIdToSave = jersey.id;
    setJersey((current) => (current ? { ...current, signed: nextValue } : current));
    setSavingSigned(true);
    try {
      const updated = await updateJerseyStory(accessToken, jerseyIdToSave, { signed: nextValue });
      setJersey(updated);
      syncCollectionCache(updated);
    } catch {
      setJersey((current) => (current ? { ...current, signed: !nextValue } : current));
      showEditFailed();
    } finally {
      setSavingSigned(false);
    }
  };

  // The sheet stays open until the story is saved, so a failed save keeps what was typed.
  const saveStory = (story: string) =>
    exclusively(async () => {
      if (!accessToken || !jersey) {
        return;
      }
      setStoryError(undefined);
      try {
        const updated = await updateJerseyStory(accessToken, jersey.id, { notes: story });
        setJersey(updated);
        syncCollectionCache(updated);
        closeSurface();
      } catch {
        setStoryError(copy.jerseyDetail.editFailure);
      }
    });

  const openStory = () => {
    setStoryError(undefined);
    openSurface({ kind: "story" });
  };

  const handleAddPhoto = async (role: PhotoChoice["role"]) => {
    if (!accessToken || !jersey || addingPhoto) {
      return;
    }

    setPhotoError(null);
    try {
      const uris = await pickGalleryPhotos(
        { quality: captureQualityForRole(PHOTO_PREPARE_ROLE) },
        expoGalleryPickerAdapter,
      );
      const uri = uris?.[0];
      if (!uri) {
        return;
      }

      setAddingPhoto(true);
      const contentBase64 = await readPreparedPhotoBase64(uri, PHOTO_PREPARE_ROLE, "display");
      const updated = await addUserJerseyPhoto(accessToken, jersey.id, {
        role,
        source: "gallery",
        contentBase64,
      });
      setJersey(updated);
      syncCollectionCache(updated);
    } catch {
      setPhotoError(copy.jerseyDetail.photoAddError);
    } finally {
      setAddingPhoto(false);
    }
  };

  // Samling keeps a place-overview cache that only refetches when the place goes live again;
  // drop the deleted jersey from it so Samling never shows it.
  const dropFromCollectionCache = (deletedId: string) => {
    const previous = readPlaceOverview("collection");
    if (!previous) {
      return;
    }
    writePlaceOverview("collection", {
      ...previous,
      jerseys: previous.jerseys.filter((item) => item.id !== deletedId),
      allJerseys: previous.allJerseys.filter((item) => item.id !== deletedId),
      totalJerseyCount: Math.max(0, previous.totalJerseyCount - 1),
    });
  };

  const handleDelete = async () => {
    if (!accessToken || !jerseyId) {
      return;
    }

    setDeleting(true);
    try {
      await deleteUserJersey(accessToken, jerseyId);
      dropFromCollectionCache(jerseyId);
      setDeleteSheetOpen(false);
      router.replace("/(tabs)/collection");
    } catch {
      setDeleteSheetOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  // The More sheet closes first; on iOS the confirm Sheet waits for Modal.onDismiss so it does
  // not layer over a closing Modal.
  const runPendingMoreAction = () => {
    const next = pendingMoreAction.current;
    pendingMoreAction.current = null;
    if (next === "delete") {
      setDeleteSheetOpen(true);
    }
    // The system picker may only be shown once the sheet's Modal has left the screen.
    else if (next) {
      void handleAddPhoto(next);
    }
  };

  const chooseMoreAction = (action: PendingMoreAction) => {
    setMoreOpen(false);
    pendingMoreAction.current = action;
    if (Platform.OS !== "ios") {
      runPendingMoreAction();
    }
  };

  const closeSurface = () => {
    if (surfaceRef.current) {
      surfaceHiding.current = Platform.OS === "ios";
    }
    surfaceRef.current = null;
    setSurface(null);
  };

  const presentSurface = (next: EditSurface) => {
    if (surfaceHiding.current) {
      nextSurface.current = next;
      return;
    }
    surfaceRef.current = next;
    setSurface(next);
  };

  const openSurface = (next: EditSurface) => {
    if (busy.current) {
      return;
    }
    presentSurface(next);
  };

  const onSurfaceHidden = () => {
    surfaceHiding.current = false;
    const next = nextSurface.current;
    nextSurface.current = null;
    if (next) {
      presentSurface(next);
    }
  };

  const showEditFailed = () => {
    Toast.show({ type: "error", position: "bottom", text1: copy.jerseyDetail.editFailure });
  };

  /** Runs one edit start to finish; a second edit while it runs is ignored. */
  const exclusively = async (work: () => Promise<void>) => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      await work();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  // The edit shows on screen at once; the server answer replaces it (a club change changes the
  // labels and the squad), and a failed save puts the old jersey back.
  const saveOutcome = async (outcome: Extract<JerseyEditOutcome, { status: "ok" }>) => {
    if (!accessToken || !jersey) {
      return;
    }
    const previous = jersey;
    setJersey(outcome.optimistic);
    try {
      const updated = await updateUserJersey(accessToken, previous.id, outcome.body);
      setJersey(updated);
      syncCollectionCache(updated);
    } catch {
      setJersey(previous);
      showEditFailed();
    }
  };

  const submitEdit = (edit: JerseyEdit) =>
    exclusively(async () => {
      if (!jersey) {
        return;
      }
      const outcome = applyJerseyEdit(jersey, edit);
      if (outcome.status === "ok") {
        await saveOutcome(outcome);
      }
    });

  const sideId = jersey?.clubId ?? jersey?.nationalTeamId ?? null;

  const chooseSeason = (season: Named) => {
    if (!accessToken || !jersey || !sideId || season.id === jersey.seasonId) {
      return;
    }
    const current = jersey;
    void exclusively(async () => {
      try {
        // The squad and the patches are only needed to check what the jersey already carries.
        const [squad, patches] = await Promise.all([
          current.playerId
            ? searchCatalogPlayers(accessToken, "", getLocale(), {
                clubId: sideId,
                seasonId: season.id,
              }).then((response) => response.items)
            : Promise.resolve([]),
          (current.patches ?? []).length > 0
            ? fetchSeasonPatches(accessToken, season.id).then((response) => response.items)
            : Promise.resolve([]),
        ]);
        const outcome = applyJerseyEdit(current, { kind: "season", season, squad, patches });
        if (outcome.status === "ok") {
          await saveOutcome(outcome);
        }
      } catch {
        showEditFailed();
      }
    });
  };

  // Club picked: nothing is saved. The confirm sheet says what is kept and what is reset.
  const chooseClub = (club: Side, seasons: Named[]) => {
    if (!jersey) {
      return;
    }
    const outcome = applyJerseyEdit(jersey, {
      kind: "club",
      club,
      seasons,
      patches: jersey.patches ?? [],
    });
    presentSurface({
      kind: "club-confirm",
      club,
      seasons,
      copy: clubChangeCopy(jersey, club.label, outcome.reset),
      needsSeason: outcome.status === "choose-season",
    });
  };

  const pickClub = (row: Side) => {
    if (!accessToken || !jersey || row.id === (jersey.clubId ?? jersey.nationalTeamId)) {
      return;
    }
    const club: Side = { id: row.id, label: row.label, kind: row.kind };
    void exclusively(async () => {
      try {
        const { seasons } = await fetchClubSeasons(accessToken, club.id);
        chooseClub(club, seasons);
      } catch {
        showEditFailed();
      }
    });
  };

  const confirmClubChange = (open: Extract<EditSurface, { kind: "club-confirm" }>) => {
    closeSurface();
    if (open.needsSeason) {
      presentSurface({ kind: "club-season", club: open.club, seasons: open.seasons });
      return;
    }
    if (!jersey) {
      return;
    }
    void submitEdit({
      kind: "club",
      club: open.club,
      seasons: open.seasons,
      patches: jersey.patches ?? [],
    });
  };

  // The new club lacks the jersey's season: the collector picks one, then the club and the
  // season are saved together.
  const chooseSeasonForNewClub = (
    open: Extract<EditSurface, { kind: "club-season" }>,
    season: Named,
  ) => {
    if (!accessToken || !jersey) {
      return;
    }
    const current = jersey;
    void exclusively(async () => {
      try {
        const patches =
          (current.patches ?? []).length > 0
            ? (await fetchSeasonPatches(accessToken, season.id)).items
            : [];
        const outcome = applyJerseyEdit(current, {
          kind: "club",
          club: open.club,
          seasons: open.seasons,
          chosenSeason: season,
          patches,
        });
        if (outcome.status === "ok") {
          await saveOutcome(outcome);
        }
      } catch {
        showEditFailed();
      }
    });
  };

  const openBidTarget = (target: BidRowTarget) => {
    if (target.kind === "thread") {
      router.push(`/(tabs)/inbox/${target.conversationId}`);
      return;
    }
    // Several bidders: the screen of the bids on this jersey.
    router.push(`/(tabs)/inbox/jersey/${target.jerseyId}`);
  };

  const view = useMemo(
    () => (jersey ? buildJerseyDetailView({ jersey, formatTime: formatThreadTime }) : null),
    [jersey],
  );
  const visibilityView = jerseyVisibilityView(visibility);
  const photoHeaders = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  if (loading) {
    return (
      <Screen testID="jersey-detail-loading">
        <DrillHeader
          title={copy.jerseyDetail.page.title}
          backLabel={copy.jerseyDetail.page.back}
          onBack={() => router.back()}
        />
        <Skeleton shape="tile" />
        <Inset all="lg">
          <Stack gap="md">
            <Skeleton shape="line" />
            <Skeleton shape="line" />
          </Stack>
        </Inset>
      </Screen>
    );
  }

  if (loadFailed) {
    return (
      <Screen testID="jersey-detail-load-error">
        <DrillHeader
          title={copy.jerseyDetail.page.title}
          backLabel={copy.jerseyDetail.page.back}
          onBack={() => router.back()}
        />
        <Inset y="xxl">
          <EmptyState
            title={copy.jerseyDetail.loadError.title}
            body={copy.jerseyDetail.loadError.body}
            action={{
              label: copy.jerseyDetail.loadError.retry,
              onPress: retryLoad,
              testID: "jersey-detail-load-retry",
            }}
          />
        </Inset>
      </Screen>
    );
  }

  if (!jersey || !view) {
    return (
      <Screen testID="jersey-detail-not-found">
        <DrillHeader
          title={copy.jerseyDetail.page.title}
          backLabel={copy.jerseyDetail.page.back}
          onBack={() => router.back()}
        />
        <Inset all="lg">
          <Text variant="body" color="contentSecondary">
            {copy.jerseyDetail.page.notFound}
          </Text>
        </Inset>
      </Screen>
    );
  }

  const bidRow = view.bidRow;
  const addPlayer = view.addPlayer;
  const front = jersey.photos[0];
  const heroPhotos = jersey.photos.map((photo, index) => ({
    id: photo.id,
    source: { uri: resolvePhotoUrl(photo.photoUrl, "lightbox"), headers: photoHeaders },
    accessibilityLabel: copy.jerseyDetail.photoLabel(
      view.header.title,
      null,
      index + 1,
      jersey.photos.length,
    ),
  }));
  const stripPhotos = view.stripPhotos.map((photo) => ({
    id: photo.id,
    source: { uri: resolvePhotoUrl(photo.photoUrl, "grid"), headers: photoHeaders },
    accessibilityLabel: photo.accessibilityLabel,
  }));
  const openFact = (key: JerseyFactKey) => openSurface({ kind: "fact", key });
  const openPlayer = () => openSurface({ kind: "player" });

  return (
    <Screen testID="jersey-detail-own" safeTop={false}>
      <JerseyPage
        title={view.pageTitle}
        photos={heroPhotos}
        backLabel={copy.jerseyDetail.page.back}
        moreLabel={copy.jerseyDetail.page.more}
        onBack={() => router.back()}
        onMore={() => setMoreOpen(true)}
      >
        {addingPhoto ? <Banner title={copy.jerseyDetail.page.addingPhoto} /> : null}
        {photoError ? <Banner variant="error" title={photoError} /> : null}
        {view.hiddenNotice ? (
          <Banner
            title={view.hiddenNotice.title}
            message={view.hiddenNotice.message}
            testID="jersey-hidden-by-staff"
          />
        ) : null}
        <JerseyHeader
          header={view.header}
          crestUri={view.header.markUrl ? resolvePhotoUrl(view.header.markUrl) : null}
          crestHeaders={photoHeaders}
          disabled={saving}
          onClubPress={() => openSurface({ kind: "club" })}
          onSeasonPress={() => openSurface({ kind: "season" })}
          onTypePress={() => openFact("type")}
          onPlayerPress={openPlayer}
        />
        <VisibilityControl
          label={visibilityView.label}
          options={visibilityView.options}
          value={visibilityView.value}
          onChange={(step) => void visibilityChoices.choose(step)}
          line={visibilityView.line}
          testID="jersey-detail-visibility"
        />
        {view.story ? <JerseyStoryQuote story={view.story} onPress={openStory} /> : null}
        {bidRow ? <JerseyBidRow row={bidRow} onPress={() => openBidTarget(bidRow.target)} /> : null}
        {/* The bid row brings its own hairlines; without it the player row needs one on top. */}
        {addPlayer && !bidRow ? (
          <Inset x="lg">
            <Divider />
          </Inset>
        ) : null}
        {addPlayer ? (
          <ListRow
            variant="value"
            title={addPlayer.title}
            value={addPlayer.value}
            onPress={openPlayer}
            testID="jersey-detail-player-row"
          />
        ) : null}
        {view.signature ? (
          <SignatureCloseUp
            signature={view.signature}
            source={{
              uri: resolvePhotoUrl(view.signature.photoUrl, "lightbox"),
              headers: photoHeaders,
            }}
          />
        ) : null}
        {view.addSignature ? (
          <ListRow
            variant="value"
            title={view.addSignature.title}
            value={view.addSignature.value}
            onPress={() => void handleAddPhoto("signature")}
            testID="jersey-detail-add-signature"
          />
        ) : null}
        <FactsRow facts={view.facts} disabled={saving} onPress={openFact} />
        <PhotoStrip photos={stripPhotos} />
        {view.addStory ? (
          <ListRow
            variant="value"
            title={view.addStory.title}
            value={view.addStory.value}
            onPress={openStory}
            testID="jersey-detail-add-story"
          />
        ) : null}
        <ListRow
          variant="switch"
          title={copy.jerseyDetail.signed}
          on={jersey.signed ?? false}
          disabled={savingSigned}
          onChange={(value) => void toggleSigned(value)}
          testID="jersey-detail-signed"
        />
      </JerseyPage>

      <JerseyConditionSheet
        visible={surface?.kind === "fact" && surface.key === "condition"}
        condition={jersey.condition}
        onSelect={(value) => void submitEdit({ kind: "condition", value })}
        onDismiss={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <JerseyFactSheet
        visible={surface?.kind === "fact" && surface.key !== "condition"}
        factKey={surface?.kind === "fact" && surface.key !== "condition" ? surface.key : null}
        jersey={jersey}
        accessToken={accessToken}
        onSelect={(edit) => void submitEdit(edit)}
        onDismiss={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <JerseySeasonSheet
        visible={surface?.kind === "season"}
        title={copy.jerseyDetail.page.season}
        sideId={sideId}
        currentSeasonId={jersey.seasonId}
        accessToken={accessToken}
        onSelect={chooseSeason}
        onDismiss={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <JerseyStorySheet
        visible={surface?.kind === "story"}
        story={jersey.notes}
        saving={saving}
        error={storyError}
        onSave={(story) => void saveStory(story)}
        onDismiss={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <JerseyPlayerPicker
        visible={surface?.kind === "player"}
        jersey={jersey}
        accessToken={accessToken}
        onSelect={(player) => void submitEdit({ kind: "player", player })}
        onRemove={() => void submitEdit({ kind: "player", player: null })}
        onDismiss={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <ClubPickerOverlay
        visible={surface?.kind === "club"}
        accessToken={accessToken}
        selectedClubId={jersey.clubId ?? jersey.nationalTeamId}
        onSelect={pickClub}
        onDismiss={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <JerseyClubChangeSheet
        visible={surface?.kind === "club-confirm"}
        copy={surface?.kind === "club-confirm" ? surface.copy : null}
        onConfirm={() => surface?.kind === "club-confirm" && confirmClubChange(surface)}
        onKeep={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <JerseySeasonSheet
        visible={surface?.kind === "club-season"}
        title={
          surface?.kind === "club-season"
            ? copy.jerseyDetail.page.seasonAt(surface.club.label)
            : copy.jerseyDetail.page.season
        }
        sideId={surface?.kind === "club-season" ? surface.club.id : null}
        currentSeasonId={null}
        accessToken={accessToken}
        onSelect={(season) =>
          surface?.kind === "club-season" && chooseSeasonForNewClub(surface, season)
        }
        onDismiss={closeSurface}
        onModalHide={onSurfaceHidden}
      />

      <JerseyMoreSheet
        visible={moreOpen}
        photoChoices={
          canAddJerseyPhoto(jersey.photos.length) && !addingPhoto
            ? jerseyPhotoChoices(jersey.signed ?? false)
            : []
        }
        onDismiss={() => {
          pendingMoreAction.current = null;
          setMoreOpen(false);
        }}
        onModalHide={runPendingMoreAction}
        onAddPhoto={chooseMoreAction}
        onDelete={() => chooseMoreAction("delete")}
      />

      <JerseyDeleteConfirmSheet
        visible={deleteSheetOpen}
        copy={jerseyDeleteConfirmCopy(jersey)}
        photo={
          front
            ? { uri: resolvePhotoUrl(front.photoUrl, "grid"), headers: photoHeaders }
            : undefined
        }
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onDismiss={() => setDeleteSheetOpen(false)}
      />
    </Screen>
  );
}
