import { PHOTO_ROLES } from "@kit/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchUnsignedVisionJob, startUnsignedVisionSuggest } from "@/api/vision";
import { loadPersistedCaptureSession } from "@/capture/captureFlow";
import { getActiveDraft, photoUriForRole } from "@/capture/captureSession";
import { buildIdentitySuggestRequest } from "@/capture/identitySuggestRequest";
import { AnalysisView } from "@/first-session/analysis-view";
import { DEMO_ROW_KEYS, type DemoRowKey } from "@/first-session/demo";
import {
  classifyVisionJob,
  type VisionRows,
  visionResolvedRows,
  visionReveal,
} from "@/first-session/vision-result";

const VISION_TIMEOUT_MS = 12_000;
const VISION_POLL_MS = 2_000;

type FirstSessionAnalysingScreenProps = {
  captureSessionId: string;
  onVisionComplete: () => void;
  onVisionFailed: () => void;
  onFillSelf: () => void;
};

/**
 * Own-photo road: the collector's photo with a scan line over it, then club,
 * season and type resolve one row at a time. Real unsigned Vision, no seconds
 * counter until a time is measured. The door opens over the finished result.
 */
export function FirstSessionAnalysingScreen({
  captureSessionId,
  onVisionComplete,
  onVisionFailed,
  onFillSelf,
}: FirstSessionAnalysingScreenProps) {
  const [rows, setRows] = useState<VisionRows>({});
  const [resolved, setResolved] = useState<DemoRowKey[]>([]);
  const [done, setDone] = useState(false);

  // Latest handlers, so a host re-render never restarts the Vision run.
  const handlers = useRef({ onVisionComplete, onVisionFailed });
  handlers.current = { onVisionComplete, onVisionFailed };
  const settledRef = useRef(false);

  const draft = useMemo(() => {
    const state = loadPersistedCaptureSession(captureSessionId);
    return state ? getActiveDraft(state) : null;
  }, [captureSessionId]);

  const stagePhotoUri = useMemo(() => {
    if (!draft) {
      return null;
    }
    for (const role of PHOTO_ROLES) {
      const uri = photoUriForRole(draft, role);
      if (uri) {
        return uri;
      }
    }
    return null;
  }, [draft]);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;
    let jobId: string | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;
    const startedAt = Date.now();

    const settle = (outcome: "complete" | "failed") => {
      if (settledRef.current || cancelled) {
        return;
      }
      settledRef.current = true;
      if (interval) {
        clearInterval(interval);
      }
      setDone(true);
      if (outcome === "complete") {
        handlers.current.onVisionComplete();
      } else {
        handlers.current.onVisionFailed();
      }
    };

    if (!draft || draft.photos.length === 0) {
      settle("failed");
      return;
    }

    const showResult = (found: VisionRows) => {
      if (settledRef.current) {
        return;
      }
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
      setRows(found);
      const reveal = visionReveal(found);
      DEMO_ROW_KEYS.forEach((key) => {
        const at = reveal.rowAtMs[key];
        if (at === undefined) {
          return;
        }
        timers.push(setTimeout(() => setResolved(visionResolvedRows(reveal, at)), at));
      });
      // The door opens once the last row has resolved.
      timers.push(setTimeout(() => settle("complete"), reveal.doneAtMs));
    };

    const poll = async () => {
      if (cancelled || settledRef.current || !jobId) {
        return;
      }
      if (Date.now() - startedAt >= VISION_TIMEOUT_MS) {
        settle("failed");
        return;
      }
      try {
        const outcome = classifyVisionJob(await fetchUnsignedVisionJob(jobId));
        if (cancelled || settledRef.current) {
          return;
        }
        if (outcome.kind === "ready") {
          showResult(outcome.rows);
        } else if (outcome.kind === "failed") {
          settle("failed");
        }
      } catch {
        settle("failed");
      }
    };

    void (async () => {
      try {
        const payload = await buildIdentitySuggestRequest(draft);
        jobId = await startUnsignedVisionSuggest(payload);
      } catch {
        // Includes the anonymous cap (HTTP 429): the failure screen says so.
        settle("failed");
        return;
      }
      if (cancelled) {
        return;
      }
      interval = setInterval(() => {
        void poll();
      }, VISION_POLL_MS);
      void poll();
    })();

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [draft]);

  return (
    <AnalysisView
      status="reading"
      testID="analysing-stage"
      actionTestIdPrefix="analysing"
      photoUri={stagePhotoUri}
      rows={rows}
      resolved={resolved}
      done={done}
      // Udfyld selv works from the first frame.
      onAction={() => onFillSelf()}
    />
  );
}
