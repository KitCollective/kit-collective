import { useEffect, useRef, useState } from "react";
import Toast from "react-native-toast-message";
import { deleteUserJerseys, fetchCollectionJerseys } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { recordHangUp } from "@/collection/new-since-hang-up";
import { copy } from "@/locales";
import { writePlaceOverview } from "@/navigation/place-overview-cache";
import { securePromptStore } from "@/profile-prompt/secure-prompt-store";
import { appSavePorts } from "./appSavePorts";
import { bulkOverviewView } from "./bulkOverview";
import { loadPersistedCaptureSession } from "./captureFlow";
import { canSave, restoreHungDrafts } from "./captureSession";
import type { CaptureJerseyDraft, CaptureSessionMutator } from "./captureSessionTypes";
import { addRun, batchScreen, continueWithHung, type HangBatch } from "./hangBatch";
import { hangUpJerseys } from "./hangUpJerseys";
import { saveConfirmJersey } from "./saveConfirmJersey";

/**
 * Hæng n trøjer op and what follows it: the batch that went up, a retry of the ones that did
 * not, and the undo of the whole batch.
 */
export function useHangUp({
  sessionId,
  accessToken,
  mutate,
}: {
  sessionId: string | undefined;
  accessToken: string | null;
  mutate: CaptureSessionMutator;
}) {
  const [batch, setBatch] = useState<HangBatch | null>(null);
  const [hanging, setHanging] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const runningRef = useRef(false);
  const leftRef = useRef(false);
  useEffect(() => {
    leftRef.current = false;
    return () => {
      leftRef.current = true;
    };
  }, []);

  const screen = batchScreen(batch);

  // Samling marks what this hang-up saved as "Ny"; a retry adds to the same hang-up.
  const userId = useAuth().user?.id ?? null;
  const batchRef = useRef(batch);
  batchRef.current = batch;

  // "Nu har du n trøjer": asked once the jerseys hang. The line is left out if it fails.
  useEffect(() => {
    if (screen !== "hung" || !accessToken) {
      setTotal(null);
      return;
    }
    let current = true;
    fetchCollectionJerseys(accessToken).then(
      (response) => current && setTotal(response.jerseys.length),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [accessToken, screen]);

  const save = async (draftId: string) => {
    const current = sessionId ? loadPersistedCaptureSession(sessionId) : null;
    const draft = current?.drafts.find((entry) => entry.id === draftId);
    // Leaving the overview stops the batch after the jersey being saved.
    if (!sessionId || !current || !draft || leftRef.current) {
      return { jerseyId: null, offline: false };
    }
    const outcome = await saveConfirmJersey(appSavePorts, {
      draft,
      sessionId,
      accessToken,
      visionJobId: draft.identityRead?.jobId ?? null,
      selectedSeasonLabel: draft.seasonLabel,
      branch: current.branch,
      mutate,
    });
    if (outcome.status === "overview-continue") {
      return { jerseyId: outcome.jerseyId, offline: false };
    }
    if (outcome.status === "saved") {
      return { jerseyId: outcome.jersey.id, offline: false };
    }
    return { jerseyId: null, offline: outcome.status === "error" && outcome.offline === true };
  };

  const run = async (drafts: CaptureJerseyDraft[]) => {
    if (runningRef.current || drafts.length === 0) {
      return;
    }
    runningRef.current = true;
    setHanging(true);
    const result = await hangUpJerseys({ draftIds: drafts.map((draft) => draft.id), save });
    runningRef.current = false;
    // Recorded before the leave check: leaving mid-run still keeps what the API saved.
    if (userId && result.saved.length > 0) {
      const earlier = batchRef.current?.hung.map((entry) => entry.jerseyId) ?? [];
      const saved = result.saved.map((entry) => entry.jerseyId);
      void recordHangUp(securePromptStore, userId, [...earlier, ...saved], Date.now());
    }
    // Samling shows its cached list first: refresh it now, so "Se trøjerne" lands on the new
    // jerseys instead of the collection as it was before the hang-up.
    if (accessToken && result.saved.length > 0) {
      fetchCollectionJerseys(accessToken).then(
        ({ jerseys }) =>
          writePlaceOverview("collection", {
            jerseys,
            allJerseys: jerseys,
            totalJerseyCount: jerseys.length,
          }),
        () => undefined,
      );
    }
    if (leftRef.current) {
      return;
    }
    setHanging(false);
    setBatch((previous) => addRun(previous, drafts, result));
  };

  /**
   * Hæng op. The overview hangs every settled jersey once all of them are complete; the stage
   * names the ready jerseys itself (`draftIds`), and only those that can still be saved go.
   */
  const hangUp = (draftIds?: readonly string[]) => {
    const state = sessionId ? loadPersistedCaptureSession(sessionId) : null;
    if (!state) {
      return;
    }
    if (draftIds) {
      const wanted = new Set(draftIds);
      void run(state.drafts.filter((draft) => wanted.has(draft.id) && canSave(draft)));
      return;
    }
    const { hang } = bulkOverviewView(state, { readingIds: new Set() });
    if (!hang.enabled) {
      return;
    }
    const wanted = new Set(hang.draftIds);
    void run(state.drafts.filter((draft) => wanted.has(draft.id)));
  };

  /** Prøv igen: every failed jersey, or only the one named. The saved ones are left alone. */
  const retry = (draftId?: string) => {
    const failed = batch?.failed ?? [];
    void run(draftId ? failed.filter((draft) => draft.id === draftId) : failed);
  };

  const undo = async () => {
    if (!batch || !accessToken || runningRef.current) {
      return;
    }
    runningRef.current = true;
    setUndoing(true);
    try {
      await deleteUserJerseys(
        accessToken,
        batch.hung.map((entry) => entry.jerseyId),
      );
      mutate((current) =>
        restoreHungDrafts(
          current,
          batch.hung.map((entry) => entry.draft),
        ),
      );
      setBatch(null);
    } catch {
      Toast.show({
        type: "error",
        position: "bottom",
        text1: copy.capture.hungUp.undoFailed,
        props: { onRetry: () => void undo() },
      });
    }
    runningRef.current = false;
    setUndoing(false);
  };

  return {
    batch,
    screen,
    total,
    hanging,
    undoing,
    hangUp,
    retry,
    undo,
    /** Fortsæt: on to the hung-up moment with what is saved. */
    continueOn: () => setBatch((current) => (current ? continueWithHung(current) : null)),
    /** Back to the jerseys that are still to be done. */
    done: () => setBatch(null),
  };
}
