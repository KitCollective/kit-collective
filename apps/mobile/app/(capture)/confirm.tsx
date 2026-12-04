import type { VisionSeasonSuggestion } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView } from "react-native";
import { useAuth } from "@/auth/AuthProvider";
import { captureScrollStyle } from "@/capture/capture-style";
import {
  addJerseyDraft,
  answerMissingSeason,
  catalogSideId,
  setActiveDraft,
  switchSingleToBulkBind,
} from "@/capture/captureSession";
import { resolveVisionEnabled } from "@/capture/chooserVision";
import {
  confirmDockButton,
  confirmSaveEnabled,
  hasPendingLowConfidence,
  resolveIdentityBlock,
} from "@/capture/confirmIdentityBlock";
import { markConfirmSeasonEdited } from "@/capture/confirmManualEdits";
import { confirmJerseyIndexPlacement } from "@/capture/confirmPhotoStrip";
import { visionMatcherRemainingToOutOfQuota } from "@/capture/confirmVisionQuota";
import { visionRequestToken } from "@/capture/identitySuggestRequest";
import { OfflinePhotosScreen } from "@/capture/offline-photos-screen";
import { leaveOverviewSession } from "@/capture/parkedSession";
import { warmDevicePrepareForDraftRuntime } from "@/capture/photoPrepareRuntime";
import { scanLineLedger } from "@/capture/scanLineLedger";
import { useConfirmExit } from "@/capture/use-confirm-exit";
import { useConfirmPhotos } from "@/capture/use-confirm-photos";
import { useConfirmVision } from "@/capture/use-confirm-vision";
import { useConfirmSave } from "@/capture/useConfirmSave";
import { markPath } from "@/catalog/side-mark";
import { JerseyTabBar } from "@/components/bulk/JerseyTabBar";
import { UnboundPhotosRow } from "@/components/bulk/UnboundPhotosRow";
import { ConfirmIdentityBlock } from "@/components/confirm-identity-block";
import { ConfirmPhotoViewer } from "@/components/confirm-photo-viewer";
import { ConfirmSeasonPicker } from "@/components/confirm-season-picker";
import { ConfirmSizeCondition } from "@/components/confirm-size-condition";
import { ConfirmVisionSlot } from "@/components/confirm-vision-slot";
import { PhotoLightbox } from "@/components/photo-lightbox";
import { PostSaveSheet } from "@/components/post-save-sheet";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { stickySize } from "@/prefs/stickySizeStore";
import { useVisionSwitch } from "@/prefs/vision-switch-device";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { Button, DrillHeader, Inset, ListRow, Screen, Stack, Text } from "@/ui";

export default function ConfirmScreen() {
  const router = useRouter();
  const theme = useKitTheme();
  const reduceMotion = useReduceMotion();
  const { sessionId } = useLocalSearchParams<{
    sessionId: string;
  }>();
  const { accessToken: sessionToken, requestPremiumAccess, entitlement } = useAuth();
  const visionRemembered = useVisionSwitch();
  const visionEnabled = resolveVisionEnabled(visionRemembered, entitlement?.visionMatcher);
  // Vision off means no identity and no grouping request: both hooks run without a token.
  const accessToken = visionRequestToken(sessionToken, visionEnabled);
  const [visionJobId, setVisionJobId] = useState<string | null>(null);
  const {
    state,
    isSessionResolved,
    mutate,
    refresh,
    draft,
    isBulk,
    saving,
    postSaveOpen,
    savedClub,
    savedSeasonLabel,
    savedJersey,
    savedCount,
    setSelectedSeasonLabel,
    saveLabel,
    handleSave,
    handlePostSaveDismiss,
  } = useConfirmSave({ sessionId, visionJobId });

  // Luk on an overview session parks it, so Samling keeps one row that reopens the overview.
  const exitToCollection = useConfirmExit(sessionId, state, isSessionResolved, () => {
    if (sessionId && state?.overview) {
      leaveOverviewSession(sessionId);
    }
  });
  const vision = useConfirmVision({
    accessToken,
    sessionId,
    draft,
    sessionDrafts: state?.drafts ?? [],
    mutate,
    jobId: visionJobId,
    setJobId: setVisionJobId,
    setSelectedSeasonLabel,
    onPremiumRequired: requestPremiumAccess,
    onReadSaved: refresh,
  });
  const photos = useConfirmPhotos({
    sessionId,
    state,
    draft,
    isBulk,
    mutate,
    onFirstSinglePhoto: () => {},
  });

  useEffect(() => {
    if (!draft) {
      return;
    }
    warmDevicePrepareForDraftRuntime(draft);
  }, [draft]);
  const [seasonsOpen, setSeasonsOpen] = useState(false);
  const [scanFront, setScanFront] = useState(false);
  const frontPhoto = draft?.photos.find((photo) => (photo.role ?? "front") === "front");
  const frontPhotoKey = frontPhoto ? (frontPhoto.photoId ?? frontPhoto.uri) : null;
  const visionAnalyzing = vision.analyzing;

  // The scan line runs once per photo, on its first identity read; never on a reopen.
  useEffect(() => {
    if (!visionAnalyzing) {
      setScanFront(false);
      return;
    }
    if (scanLineLedger.shouldRun(frontPhotoKey, { inFlight: true, reduceMotion })) {
      setScanFront(true);
    }
  }, [frontPhotoKey, reduceMotion, visionAnalyzing]);

  const handleSelectDraft = (draftId: string) => {
    mutate((current) => setActiveDraft(current, draftId));
  };

  const handleAddJersey = () => {
    mutate((current) =>
      addJerseyDraft(current.branch === "single" ? switchSingleToBulkBind(current) : current, {
        defaultSize: stickySize.get(),
      }),
    );
  };

  const openSection = (section: "data" | "details") => {
    if (!sessionId) {
      return;
    }
    router.push({
      pathname: section === "data" ? "/(capture)/confirm-data" : "/(capture)/confirm-details",
      params: {
        sessionId,
        ...(section === "data" && vision.catalogMissHint
          ? { visionSideHint: vision.catalogMissHint }
          : {}),
      },
    });
  };

  const chooseSeason = (seasonId: string, label: string) => {
    markConfirmSeasonEdited();
    mutate((current) => answerMissingSeason(current, current.activeDraftId, seasonId, label));
    setSelectedSeasonLabel(label);
  };

  if (!sessionId || !draft || !photos.photoUris) {
    return null;
  }

  // A single jersey that Vision could not read for want of a network: say the photos are safe.
  if (vision.offline && !isBulk) {
    return (
      <OfflinePhotosScreen
        uris={draft.photos.map((photo) => photo.uri)}
        onRetry={vision.retryOffline}
        onFillIn={vision.dismissOffline}
        onClose={exitToCollection}
      />
    );
  }

  const activeJerseyIndex = state?.drafts.findIndex((entry) => entry.id === draft.id) ?? 0;
  const activeTabLabel = copy.capture.common.jerseyNumber(activeJerseyIndex + 1);
  const outOfQuota = visionMatcherRemainingToOutOfQuota(entitlement?.visionMatcher);
  const visionOn = Boolean(accessToken) && !outOfQuota;
  const settled = vision.settledDraftIds.has(draft.id);
  // A read is running or about to start for this jersey.
  const identityInFlight = vision.analyzing || (visionOn && draft.photos.length > 0 && !settled);
  const identitySuggestion = vision.suggestion?.suggestions ?? null;
  const lowConfidencePending = !identityInFlight && hasPendingLowConfidence(identitySuggestion);
  const identityBlock = resolveIdentityBlock({
    draft,
    visionOn,
    visionUsedUp: outOfQuota,
    unreached: vision.unreached,
    inFlight: identityInFlight,
    filledByVision: vision.filledByVision,
    suggestion: identitySuggestion,
    seasonOffer: vision.seasonOffer,
  });
  const saveEnabled = confirmSaveEnabled({ draft, lowConfidencePending });
  const dock = confirmDockButton(identityBlock, saveLabel);
  const jerseyCount = state?.drafts.length ?? 1;
  const indexPlacement = confirmJerseyIndexPlacement(jerseyCount);
  const unboundUris = state?.unboundUris ?? [];
  const showSandbox = unboundUris.length > 0;
  const scroll = captureScrollStyle(theme);

  const jerseyIndex = state ? (
    <JerseyTabBar
      drafts={state.drafts}
      activeDraftId={state.activeDraftId}
      onSelectDraft={handleSelectDraft}
      onAddJersey={handleAddJersey}
      showPhotoCount
    />
  ) : null;

  return (
    <Screen safeBottom>
      {/* One jersey needs no index: only the way to add the next one. */}
      <DrillHeader
        title={copy.capture.confirm.title}
        backIcon="close"
        backLabel={copy.capture.common.close}
        backTestID="confirm-close"
        onBack={exitToCollection}
        action={
          indexPlacement === "header"
            ? {
                icon: "add",
                label: copy.capture.common.addJersey,
                testID: "jersey-index-add",
                onPress: handleAddJersey,
              }
            : undefined
        }
      />

      <ScrollView
        style={scroll.fill}
        contentContainerStyle={scroll.content}
        keyboardShouldPersistTaps="handled"
      >
        {indexPlacement === "row" ? <Inset x="lg">{jerseyIndex}</Inset> : null}

        {/* Viewer and sandbox share one tighter gap, so the sandbox reads as attached. */}
        <Stack gap="md">
          <ConfirmPhotoViewer
            photoUris={photos.photoUris}
            photoCount={draft.photos.length}
            onPressRole={photos.handlePhotoSlotPress}
            onAddPhoto={() => void photos.addPhoto()}
            scanningFront={scanFront}
          />

          {showSandbox ? (
            <Inset x="lg">
              <Stack gap="sm">
                <Text variant="caption" color="contentSecondary">
                  {copy.capture.confirm.unboundPhotos(unboundUris.length)}
                </Text>
                <UnboundPhotosRow
                  uris={unboundUris}
                  activeTabLabel={activeTabLabel}
                  onPressPhoto={photos.bindUnboundPhoto}
                  onDiscardPhoto={photos.discardUnboundPhoto}
                />
              </Stack>
            </Inset>
          ) : null}
        </Stack>

        <ConfirmVisionSlot
          catalogMiss={vision.catalogMiss}
          catalogMissHint={vision.catalogMissHint}
        />

        <ConfirmIdentityBlock
          model={identityBlock}
          onOpenData={() => openSection("data")}
          onApplySuggestion={() => void vision.applySuggestion()}
          onChooseMyself={() => {
            vision.dismissSuggestion();
            openSection("data");
          }}
          onChooseSeason={(season: VisionSeasonSuggestion) =>
            chooseSeason(season.seasonId, season.label)
          }
          onOpenSeasons={() => setSeasonsOpen(true)}
        />

        <ConfirmSizeCondition draft={draft} mutate={mutate} />

        <ListRow
          variant="value"
          title={copy.capture.confirm.badgeAndNotes}
          value={copy.capture.confirm.optional}
          testID="confirm-section-details"
          onPress={() => openSection("details")}
        />
      </ScrollView>

      <Inset x="lg">
        <Button
          label={dock.label}
          testID="confirm-save"
          loading={saving}
          waiting={dock.waiting}
          disabled={!saveEnabled}
          onPress={() => void handleSave()}
        />
      </Inset>

      <ConfirmSeasonPicker
        visible={seasonsOpen}
        accessToken={sessionToken}
        sideId={catalogSideId(draft)}
        sideName={draft.clubLabel ?? draft.nationalTeamLabel}
        markPath={markPath(draft)}
        onChoose={(season) => chooseSeason(season.id, season.label)}
        onDismiss={() => setSeasonsOpen(false)}
      />

      <PostSaveSheet
        visible={postSaveOpen}
        savedClub={savedClub}
        savedSeasonLabel={savedSeasonLabel}
        savedJersey={savedJersey}
        savedCount={savedCount}
        onDismiss={handlePostSaveDismiss}
      />

      {photos.lightboxRole !== null && photos.lightboxUri ? (
        <PhotoLightbox
          visible
          role={photos.lightboxRole}
          uri={photos.lightboxUri}
          onDismiss={photos.dismissLightbox}
          onReplace={photos.replaceLightboxPhoto}
          onDelete={photos.deleteLightboxPhoto}
          onChangeRole={photos.changeLightboxPhotoRole}
        />
      ) : null}
    </Screen>
  );
}
