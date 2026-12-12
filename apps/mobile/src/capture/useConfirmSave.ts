import type { CatalogPickerItem, CollectionJersey } from "@kit/api-contract";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { fetchClubSeasons } from "@/api/catalog";
import { fetchCollectionJerseys } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { appSavePorts } from "@/capture/appSavePorts";
import { unsavedDraftCount } from "@/capture/captureOverview";
import { canSave, catalogSideId } from "@/capture/captureSession";
import { getSaveBlockMessage } from "@/capture/saveBlockMessage";
import { saveConfirmJersey } from "@/capture/saveConfirmJersey";
import { showSaveFailureToast } from "@/capture/saveFailureToast";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import { copy } from "@/locales";

export function useConfirmSave(options: {
  sessionId: string | undefined;
  visionJobId?: string | null;
  afterBulkContinue?: "hub" | "stay";
}) {
  const router = useRouter();
  const { accessToken } = useAuth();
  const { state, isSessionResolved, mutate, refresh } = usePersistedCaptureSession(
    options.sessionId,
  );
  const [saving, setSaving] = useState(false);
  const [saveBlockMessage, setSaveBlockMessage] = useState<string | null>(null);
  const [postSaveOpen, setPostSaveOpen] = useState(false);
  const [savedClub, setSavedClub] = useState<CatalogPickerItem | null>(null);
  const [savedSeasonLabel, setSavedSeasonLabel] = useState<string | null>(null);
  const [savedJersey, setSavedJersey] = useState<CollectionJersey | null>(null);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [selectedSeasonLabel, setSelectedSeasonLabel] = useState<string | null>(null);

  const draft =
    state?.drafts.find((entry) => entry.id === state.activeDraftId) ?? state?.drafts[0] ?? null;
  const clubId = draft?.clubId;
  const nationalTeamId = draft?.nationalTeamId;
  const seasonId = draft?.seasonId;
  const isBulk = state?.branch === "bulk";

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const sideId = catalogSideId({ clubId, nationalTeamId });
    if (!accessToken || !sideId) {
      return;
    }

    let cancelled = false;
    void fetchClubSeasons(accessToken, sideId).then((response) => {
      if (cancelled) {
        return;
      }
      if (seasonId) {
        const match = response.seasons.find((season) => season.id === seasonId);
        if (match) {
          setSelectedSeasonLabel(match.label);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [accessToken, clubId, nationalTeamId, seasonId]);

  const handleSave = async () => {
    if (!draft || !options.sessionId || !state) {
      return;
    }

    setSaving(true);

    const outcome = await saveConfirmJersey(appSavePorts, {
      draft,
      sessionId: options.sessionId,
      accessToken,
      visionJobId: draft.identityRead?.jobId ?? options.visionJobId ?? null,
      selectedSeasonLabel,
      branch: state.branch,
      mutate,
    });

    setSaving(false);

    if (outcome.status === "blocked") {
      setSaveBlockMessage(outcome.message);
      return;
    }

    if (outcome.status === "error") {
      // Fire-and-forget danger toast with a Prøv igen retry — Save never waits on it.
      showSaveFailureToast(() => void handleSave(), { offline: outcome.offline });
      return;
    }

    if (outcome.status === "saved") {
      setSavedClub(outcome.club);
      setSavedSeasonLabel(outcome.seasonLabel);
      setSavedJersey(outcome.jersey);
      setSavedCount(null);
      setPostSaveOpen(true);
      // Running count is a fire-and-forget read: the sheet opens first and the
      // count line simply stays out if the fetch fails. Save never waits on it.
      if (accessToken) {
        void fetchCollectionJerseys(accessToken)
          .then((response) => setSavedCount(response.jerseys.length))
          .catch(() => undefined);
      }
      return;
    }

    if (outcome.status === "overview-continue") {
      // Gem og næste stays on Confirm for the next unsaved jersey (the saved one left the
      // drafts). After the last, back to the overview, which now shows every row as Gemt.
      if (outcome.remaining === 0) {
        router.dismissTo({
          pathname: "/(capture)/overview",
          params: { sessionId: options.sessionId },
        });
      }
      return;
    }

    if (
      outcome.status === "bulk-continue" &&
      options.afterBulkContinue === "hub" &&
      options.sessionId
    ) {
      router.replace({
        pathname: "/(capture)/confirm",
        params: { sessionId: options.sessionId },
      });
    }
  };

  const handleCommitDrill = () => {
    if (state) {
      mutate((current) => current);
    }
    router.back();
  };

  const handlePostSaveDismiss = () => {
    setPostSaveOpen(false);
    router.replace("/(tabs)/collection");
  };

  const dockHelper = saveBlockMessage ?? (draft ? getSaveBlockMessage(draft) : null);
  const saveEnabled = draft ? canSave(draft) : false;
  const moreToSave = state?.overview
    ? unsavedDraftCount(state) > 1
    : isBulk && state !== null && state.drafts.length > 1;
  const saveLabel = moreToSave ? copy.capture.confirm.saveAndNext : copy.capture.confirm.save;

  return {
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
    selectedSeasonLabel,
    setSelectedSeasonLabel,
    dockHelper,
    saveEnabled,
    saveLabel,
    handleSave,
    handleCommitDrill,
    handlePostSaveDismiss,
  };
}
