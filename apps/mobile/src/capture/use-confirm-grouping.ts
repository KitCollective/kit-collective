import { VISION_GROUPING_UPLOAD_BATCH_SIZE, type VisionJobResponse } from "@kit/api-contract";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  appendVisionGroupingPhotos,
  fetchVisionGroupingJob,
  finishVisionGroupingJob,
  openVisionGroupingJob,
} from "@/api/vision-grouping";
import { pendingUploadFailures } from "@/capture/captureOverview";
import {
  applyGroupingSuggestion,
  ensureSessionPhotoIds,
  forgetGroupingJob,
  groupingJobFingerprint,
  groupingPriorGroups,
  markGroupingSettled,
  rememberGroupingJob,
  resumableGroupingJob,
} from "@/capture/captureSession";
import type { CaptureSessionMutator, CaptureSessionState } from "@/capture/captureSessionTypes";
import {
  type GroupingUploadOutcome,
  groupingOpenRequest,
  groupsStillToPlace,
  type PreparedGroupingPhoto,
  uploadGroupingInBatches,
} from "@/capture/groupingPrepare";
import {
  closeGroupingRun,
  groupingPollTick,
  groupingTimeoutMs,
  shouldBeginGroupingStart,
} from "@/capture/groupingSuggestRequest";
import { parkSessionById, unparkSessionById } from "@/capture/parkedSession";
import { readPreparedPhotoBase64 } from "@/capture/photoBytes";
import { type PrepareProgress, photoReady, startPrepare } from "@/capture/preparePhotos";
import {
  draftStackReads,
  type PolledStack,
  type ReadsWait,
  readsQuietMs,
  type StackRead,
  serverReadsStacks,
  stackReadsSettled,
} from "@/capture/use-confirm-grouping-reads";
import { useKitTheme } from "@/kit-theme";
import { stickySize } from "@/prefs/stickySizeStore";

const GROUPING_POLL_INTERVAL_MS = 2_000;
const GROUPING_START_TIMEOUT_MS = 30_000;
/** A start request that never answers must end as "Vision did not answer", not a spinner. */
function withinTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Vision grouping start timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A photo made small enough to upload, large enough for the server to read it later. */
const readGroupingUpload = (uri: string) => readPreparedPhotoBase64(uri, "other", "groupingUpload");

/**
 * Opens a grouping job, uploads the photos to it in small batches as they are made small, and
 * finishes it. The server sorts each chunk as it fills, so `onOpened` hands the job over for
 * polling before the last photo is sent. Null when there is nothing to sort.
 */
async function sendForGrouping(input: {
  accessToken: string;
  sessionId: string;
  state: CaptureSessionState;
  uris: string[];
  onOpened?: (jobId: string) => void;
  onUploaded?: (uri: string) => void;
}): Promise<(GroupingUploadOutcome & { jobId: string }) | null> {
  const { accessToken } = input;
  const open = groupingOpenRequest({
    sessionId: input.sessionId,
    photoCount: input.uris.length,
    priorGroups: groupingPriorGroups(input.state),
  });
  if (!open) {
    return null;
  }
  const jobId = await withinTimeout(
    openVisionGroupingJob(accessToken, open),
    GROUPING_START_TIMEOUT_MS,
  );
  input.onOpened?.(jobId);
  const outcome = await uploadGroupingInBatches(input.state, input.uris, {
    batchSize: VISION_GROUPING_UPLOAD_BATCH_SIZE,
    read: readGroupingUpload,
    send: async (photos: PreparedGroupingPhoto[]) => {
      await withinTimeout(
        appendVisionGroupingPhotos(accessToken, jobId, { photos }),
        GROUPING_START_TIMEOUT_MS,
      );
    },
    onUploaded: input.onUploaded,
  });
  await withinTimeout(finishVisionGroupingJob(accessToken, jobId), GROUPING_START_TIMEOUT_MS);
  return { ...outcome, jobId };
}

type UseConfirmGroupingOptions = {
  accessToken: string | null;
  sessionId: string | undefined;
  state: CaptureSessionState | null;
  mutate: CaptureSessionMutator;
  reduceMotion: boolean;
  /** The picker's half of "Gør fotos klar", when this run follows straight on from it. */
  preparedFrom?: PrepareProgress | null;
};

/**
 * Runs Vision grouping for the bulk overview and applies every group by its own confidence
 * (`applyGroupingSuggestion`). Confident groups bind, middling ones become Tjek drafts, weak ones
 * stay without a jersey. One uncertain group never holds back the others.
 */
export function useConfirmGrouping({
  accessToken,
  sessionId,
  state,
  mutate,
  reduceMotion,
  preparedFrom = null,
}: UseConfirmGroupingOptions) {
  /** Between two landed groups, so the overview fills row by row rather than all at once. */
  const rowStaggerMs = useKitTheme().motion.duration.quick;
  const [jobId, setJobId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  /** "Gør fotos klar": from the first photo made smaller until Vision has them all. */
  const [prepare, setPrepare] = useState<PrepareProgress | null>(null);
  /** Photos are still going up; the server sorts what has arrived, so piles may land already. */
  const [uploading, setUploading] = useState(false);
  const uploadingRef = useRef(false);
  uploadingRef.current = uploading;
  const preparedFromRef = useRef(preparedFrom);
  preparedFromRef.current = preparedFrom;
  /** A look at the piles so far is being laid out; the next poll does not start another. */
  const placingRef = useRef(false);
  /** Vision did not answer (timeout or error). A run the collector stopped is not a failure. */
  const [failed, setFailed] = useState(false);
  /** Prøv Vision igen bumps this, which makes every earlier failure stale. */
  const [attempt, setAttempt] = useState(0);
  const attemptRef = useRef(0);
  attemptRef.current = attempt;
  /** Photos whose prepare was rejected: left out of the request, still in the pile (Prøv igen). */
  const [uploadFailed, setUploadFailed] = useState<string[]>([]);
  const uploadFailedRef = useRef<string[]>([]);
  uploadFailedRef.current = uploadFailed;
  const retryingUploadRef = useRef(false);
  /** The follow-up run for retried photos; polled apart so the rest of the session is not held. */
  const [followUpJobId, setFollowUpJobId] = useState<string | null>(null);
  const startedFingerprint = useRef<string | null>(null);
  /** Photos the running job sorts: a big bulk add is given longer before "Vision svarede ikke". */
  const sortingPhotoCount = useRef(0);
  const followUpPhotoCount = useRef(0);
  const failedFingerprints = useRef(new Set<string>());
  const appliedJobId = useRef<string | null>(null);
  const snapshotRef = useRef<CaptureSessionState | null>(state);
  snapshotRef.current = state;
  /** The stacks of the latest poll, with the server's read of each (slice 3). */
  const [polledGroups, setPolledGroups] = useState<readonly PolledStack[]>([]);
  /**
   * A grouping job that is done while the server still reads its stacks: polled on until every
   * read has an answer. Kept in the session (`groupingJob`), so a Collector who left comes back
   * to it.
   */
  const [readsJobId, setReadsJobId] = useState<string | null>(null);

  // No token (Vision off, or signed out) means no grouping job, so nothing waits on one.
  const jobKey = accessToken && state ? groupingJobFingerprint(state) : null;

  useEffect(() => {
    void sessionId;
    startedFingerprint.current = null;
    failedFingerprints.current.clear();
    appliedJobId.current = null;
    setJobId(null);
    setAnalyzing(false);
    setFailed(false);
    setUploadFailed([]);
    setFollowUpJobId(null);
    setPrepare(null);
    setUploading(false);
    setPolledGroups([]);
    setReadsJobId(null);
    retryingUploadRef.current = false;
  }, [sessionId]);

  const applyGroupingClose = useCallback(
    (reason: "timeout" | "error" | "skip" | "complete", fingerprint: string | null) => {
      const close = closeGroupingRun(reason);
      if (close.failed && fingerprint) {
        failedFingerprints.current.add(`${fingerprint}#${attemptRef.current}`);
      }
      setFailed(close.failed && reason !== "skip");
      setAnalyzing(close.analyzing);
    },
    [],
  );

  /**
   * Lays out the piles a result has not placed yet, one row at a time. A pile placed by an
   * earlier look at the same run is applied again only if it grew.
   */
  const placeGroups = useCallback(
    async (groups: NonNullable<VisionJobResponse["grouping"]>["groups"]) => {
      const snapshot = snapshotRef.current;
      const toPlace = snapshot ? groupsStillToPlace(snapshot, groups) : groups;
      for (const [index, group] of toPlace.entries()) {
        if (index > 0 && !reduceMotion) {
          await wait(rowStaggerMs);
        }
        mutate((current) =>
          applyGroupingSuggestion(current, { groups: [group] }, { defaultSize: stickySize.get() }),
        );
      }
    },
    [mutate, reduceMotion, rowStaggerMs],
  );

  /** A large run shows the piles found so far while its later calls are still running. */
  const placeSoFar = useCallback(
    async (job: VisionJobResponse) => {
      const groups = job.grouping?.groups ?? [];
      if (job.status !== "pending" || groups.length === 0 || placingRef.current) {
        return;
      }
      placingRef.current = true;
      try {
        await placeGroups(groups);
      } finally {
        placingRef.current = false;
      }
    },
    [placeGroups],
  );

  const applyJob = useCallback(
    async (job: VisionJobResponse): Promise<boolean> => {
      if (job.status !== "ready") {
        return false;
      }

      const groups = job.grouping?.groups ?? [];
      setPolledGroups(groups);
      await placeGroups(groups);
      // Grouped, but the server may still read stacks: keep the job until every read answered.
      const readsLeft = serverReadsStacks(groups) && !stackReadsSettled(groups);
      mutate((current) => {
        const settled = markGroupingSettled(current);
        return readsLeft
          ? rememberGroupingJob(settled, { id: job.jobId, key: current.groupingJob?.key ?? "" })
          : settled;
      });
      if (readsLeft) {
        setReadsJobId(job.jobId);
      }
      return true;
    },
    [mutate, placeGroups],
  );

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!accessToken || !sessionId) {
      return;
    }
    if (
      !shouldBeginGroupingStart({
        jobKey,
        analyzing,
        failed: Boolean(jobKey && failedFingerprints.current.has(`${jobKey}#${attempt}`)),
      })
    ) {
      return;
    }
    if (!jobKey) {
      return;
    }

    const snapshot = snapshotRef.current;
    if (!snapshot) {
      return;
    }

    startedFingerprint.current = jobKey;
    setFailed(false);
    setAnalyzing(true);

    sortingPhotoCount.current = snapshot.unboundUris.length;
    const underWay = resumableGroupingJob(snapshot, jobKey);
    if (underWay) {
      appliedJobId.current = null;
      setJobId(underWay);
      return;
    }

    const ensured = ensureSessionPhotoIds(snapshot);
    if (ensured !== snapshot) {
      snapshotRef.current = ensured;
      mutate(() => ensured);
    }

    void (async () => {
      const count = ensured.unboundUris.length;
      const picked = preparedFromRef.current;
      // Straight on from the picker, its half is done: the counter goes on where it stopped.
      let progress: PrepareProgress = picked
        ? { ...picked, total: count, exported: count, prepared: 0 }
        : startPrepare(count, { withExport: false });
      if (mountedRef.current) {
        setPrepare(progress);
      }
      try {
        const sent = await sendForGrouping({
          accessToken,
          sessionId,
          state: ensured,
          uris: ensured.unboundUris,
          onOpened: (openedJobId) => {
            // Polled from now on: the first piles land while the rest is still uploading.
            if (mountedRef.current) {
              appliedJobId.current = null;
              setUploading(true);
              setJobId(openedJobId);
            }
          },
          onUploaded: (uri) => {
            progress = photoReady(progress, "prepared", uri);
            if (mountedRef.current) {
              setPrepare(progress);
            }
          },
        });
        if (!sent) {
          if (mountedRef.current) {
            setPrepare(null);
            applyGroupingClose("skip", jobKey);
          }
          return;
        }
        // Kept even when this screen has gone: the next visit fetches this run.
        mutate((current) => rememberGroupingJob(current, { id: sent.jobId, key: jobKey }));
        if (mountedRef.current) {
          setUploadFailed(sent.failedUris);
          // Every photo is up: the Collector may close the app, Samling shows the way back.
          parkSessionById(sessionId);
          setPrepare(null);
          setUploading(false);
        }
      } catch {
        if (mountedRef.current) {
          setPrepare(null);
          setUploading(false);
          setJobId(null);
          applyGroupingClose("error", jobKey);
        }
      }
    })();
  }, [accessToken, analyzing, applyGroupingClose, attempt, jobKey, mutate, sessionId]);

  useEffect(() => {
    if (!accessToken || !jobId || !analyzing) {
      return;
    }

    let cancelled = false;
    let onScreenMs = 0;

    const poll = async () => {
      const tick = groupingPollTick({
        appState: AppState.currentState ?? null,
        onScreenMs,
        timeoutMs: groupingTimeoutMs(sortingPhotoCount.current),
      });
      if (tick === "wait") {
        return;
      }
      // The wait for Vision starts once every photo is up; a slow upload is not Vision's delay.
      if (!uploadingRef.current) {
        onScreenMs += GROUPING_POLL_INTERVAL_MS;
      }
      if (tick === "timeout") {
        // The job id stays: a slow run is still fetched on the next visit.
        if (!cancelled) {
          applyGroupingClose("timeout", startedFingerprint.current);
          setJobId(null);
        }
        return;
      }

      try {
        const job = await fetchVisionGroupingJob(accessToken, jobId);
        if (cancelled) {
          return;
        }
        if (job.status === "pending") {
          setPolledGroups(job.grouping?.groups ?? []);
          await placeSoFar(job);
          return;
        }
        if (appliedJobId.current === job.jobId) {
          return;
        }
        appliedJobId.current = job.jobId;

        const applied = await applyJob(job);
        if (!applied) {
          mutate(forgetGroupingJob);
        } else if (sessionId && mountedRef.current) {
          unparkSessionById(sessionId);
        }
        if (!cancelled) {
          applyGroupingClose(applied ? "complete" : "error", startedFingerprint.current);
          setJobId(null);
        }
      } catch {
        if (!cancelled) {
          applyGroupingClose("error", startedFingerprint.current);
          setJobId(null);
        }
      }
    };

    const interval = setInterval(() => void poll(), GROUPING_POLL_INTERVAL_MS);
    void poll();

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [accessToken, applyGroupingClose, applyJob, analyzing, jobId, mutate, placeSoFar, sessionId]);

  // A job grouped earlier whose reads were still running when the Collector left: poll on.
  const leftReadsJobId = !jobKey && !analyzing && state?.groupingJob ? state.groupingJob.id : null;
  useEffect(() => {
    if (leftReadsJobId) {
      setReadsJobId((current) => current ?? leftReadsJobId);
    }
  }, [leftReadsJobId]);

  useEffect(() => {
    if (!accessToken || !readsJobId || analyzing) {
      return;
    }

    let cancelled = false;
    // The timeout counts only time in which no read got an answer: a moving server is waited for.
    let wait: ReadsWait = { answered: 0, quietMs: 0 };
    const timeoutMs = groupingTimeoutMs(snapshotRef.current?.orderedUris.length ?? 0);
    const close = () => {
      mutate(forgetGroupingJob);
      setReadsJobId(null);
    };

    const poll = async () => {
      // Hidden, the app reads nothing: that is what lets the server send "Dine trøjer er klar".
      const tick = groupingPollTick({
        appState: AppState.currentState ?? null,
        onScreenMs: wait.quietMs,
        timeoutMs,
      });
      if (tick === "wait") {
        return;
      }
      if (tick === "timeout") {
        // Reads that stood still for a whole timeout are left to the app, which reads the rest.
        if (!cancelled) {
          close();
        }
        return;
      }
      try {
        const job = await fetchVisionGroupingJob(accessToken, readsJobId);
        if (cancelled) {
          return;
        }
        const groups = job.grouping?.groups ?? [];
        wait = readsQuietMs(wait, groups, GROUPING_POLL_INTERVAL_MS);
        setPolledGroups(groups);
        if (job.status !== "ready" || stackReadsSettled(groups)) {
          close();
        }
      } catch {
        // A poll that fails is tried again; the timeout ends a server that never answers.
        wait = { ...wait, quietMs: wait.quietMs + GROUPING_POLL_INTERVAL_MS };
      }
    };

    const interval = setInterval(() => void poll(), GROUPING_POLL_INTERVAL_MS);
    void poll();

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [accessToken, analyzing, mutate, readsJobId]);

  const stackReads = useMemo<ReadonlyMap<string, StackRead>>(
    () => (state ? draftStackReads(state, polledGroups) : new Map()),
    [polledGroups, state],
  );
  /** The server still groups or reads: a jersey it reads waits for its answer. */
  const readsOpen = analyzing || readsJobId !== null;

  /** Sortér selv i stedet: stop waiting for Vision. The photos stay without a jersey. */
  const stop = useCallback(() => {
    appliedJobId.current = null;
    setJobId(null);
    applyGroupingClose("skip", startedFingerprint.current);
    mutate((current) => markGroupingSettled(current));
  }, [applyGroupingClose, mutate]);

  /** Prøv Vision igen: forget the failed run and ask again. */
  const retry = useCallback(() => {
    appliedJobId.current = null;
    setFailed(false);
    mutate(forgetGroupingJob);
    setAttempt((current) => current + 1);
  }, [mutate]);

  /** Prøv igen: prepare only the failed photos and send them as a follow-up run. */
  const retryUpload = useCallback(async () => {
    const snapshot = snapshotRef.current;
    if (!accessToken || !sessionId || !snapshot || retryingUploadRef.current) {
      return;
    }
    const uris = pendingUploadFailures(uploadFailedRef.current, snapshot);
    if (uris.length === 0) {
      setUploadFailed([]);
      return;
    }

    retryingUploadRef.current = true;
    followUpPhotoCount.current = uris.length;
    try {
      const sent = await sendForGrouping({ accessToken, sessionId, state: snapshot, uris });
      if (!mountedRef.current) {
        return;
      }
      // Nothing to send (a lone photo with no jersey to join) still counts as uploaded.
      setUploadFailed(sent?.failedUris ?? []);
      if (sent && sent.uploadedUris.length > 0) {
        setFollowUpJobId(sent.jobId);
      }
    } catch {
      if (mountedRef.current) {
        setUploadFailed(uris);
      }
    } finally {
      retryingUploadRef.current = false;
    }
  }, [accessToken, sessionId]);

  useEffect(() => {
    if (!accessToken || !followUpJobId) {
      return;
    }

    let cancelled = false;
    const startedAt = Date.now();

    const poll = async () => {
      if (Date.now() - startedAt >= groupingTimeoutMs(followUpPhotoCount.current)) {
        // Vision did not answer; the photos were uploaded and wait in the pile.
        if (!cancelled) {
          setFollowUpJobId(null);
        }
        return;
      }

      try {
        const job = await fetchVisionGroupingJob(accessToken, followUpJobId);
        if (cancelled || job.status === "pending") {
          return;
        }
        if (job.status === "ready") {
          await applyJob(job);
        }
        if (!cancelled) {
          setFollowUpJobId(null);
        }
      } catch {
        if (!cancelled) {
          setFollowUpJobId(null);
        }
      }
    };

    const interval = setInterval(() => void poll(), GROUPING_POLL_INTERVAL_MS);
    void poll();

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [accessToken, applyJob, followUpJobId]);

  // Vision has every photo, so closing the app no longer stops the sorting.
  const accepted = analyzing && jobId !== null && !uploading;

  return {
    analyzing,
    accepted,
    failed,
    stop,
    retry,
    uploadFailed,
    retryUpload,
    prepare,
    stackReads,
    readsOpen,
  };
}
