import { useEffect, useRef, useState } from "react";
import { bulkOverviewView } from "./bulkOverview";
import { loadPersistedCaptureSession } from "./captureFlow";
import type { CaptureSessionMutator } from "./captureSessionTypes";
import { hangUpJerseys } from "./hangUpJerseys";
import { saveConfirmJersey } from "./saveConfirmJersey";
import { showSaveFailureToast } from "./saveFailureToast";

/** Hæng n trøjer op: the overview's one action. A jersey that fails stays, with a retry. */
export function useHangUp({
  sessionId,
  accessToken,
  mutate,
}: {
  sessionId: string | undefined;
  accessToken: string | null;
  mutate: CaptureSessionMutator;
}) {
  const [hanging, setHanging] = useState(false);
  const runningRef = useRef(false);
  const leftRef = useRef(false);
  useEffect(() => {
    leftRef.current = false;
    return () => {
      leftRef.current = true;
    };
  }, []);

  const hangUp = async () => {
    const state = sessionId ? loadPersistedCaptureSession(sessionId) : null;
    if (!sessionId || !state || runningRef.current) {
      return;
    }
    const { hang } = bulkOverviewView(state, { readingIds: new Set() });
    if (!hang.enabled) {
      return;
    }
    runningRef.current = true;
    setHanging(true);
    const result = await hangUpJerseys({
      draftIds: hang.draftIds,
      save: async (draftId) => {
        const current = loadPersistedCaptureSession(sessionId);
        const draft = current?.drafts.find((entry) => entry.id === draftId);
        // Leaving the overview stops the batch after the jersey being saved.
        if (!current || !draft || leftRef.current) {
          return { status: "skipped" };
        }
        return saveConfirmJersey({
          draft,
          sessionId,
          accessToken,
          visionJobId: draft.identityRead?.jobId ?? null,
          selectedSeasonLabel: draft.seasonLabel,
          branch: current.branch,
          mutate,
        });
      },
    });
    runningRef.current = false;
    if (leftRef.current) {
      return;
    }
    setHanging(false);
    if (result.failed > 0) {
      showSaveFailureToast(() => void hangUp(), { offline: result.offline });
    }
  };

  return { hanging, hangUp };
}
