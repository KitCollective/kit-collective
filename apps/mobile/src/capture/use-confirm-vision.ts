import type {
  VisionFieldPreselect,
  VisionJobResponse,
  VisionSuggestions,
  VisionSuggestRequest,
} from "@kit/api-contract";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  catalogSideId,
  selectDraftKitType,
  setDraftBadge,
  setDraftCatalogSide,
  setDraftPlayer,
  setDraftSeason,
  updateDraft,
} from "@/capture/captureSession";
import type {
  CaptureJerseyDraft,
  CaptureSessionMutator,
  DraftIdentityRead,
} from "@/capture/captureSessionTypes";
import {
  confirmManualEditMask,
  resetConfirmManualEdits,
  setConfirmManualEditsDraft,
} from "@/capture/confirmManualEdits";
import {
  IDENTITY_PARALLEL_READS,
  IDENTITY_TIMEOUT_ERROR,
  type IdentityReadSlots,
  identityQueueFingerprint,
  identityRunKey,
  identitySettledSnapshot,
  isIdentityReadNeeded,
  nextQueuedIdentityDraft,
  pumpIdentityReads,
  raceWithTimeout,
  remainingIdentityBudget,
  shouldAttemptIdentityQueue,
  shouldSyncIdentityChrome,
  withDraftId,
  withoutDraftId,
} from "@/capture/identityDraftQueue";
import {
  EMPTY_IDENTITY_DRAFT_STATE,
  type IdentityDraftState,
  type IdentityDraftStates,
  identityStateFromDraft,
  landIdentityResult,
  patchIdentityState,
  resetIdentityState,
  seasonOfferFromAccepted,
} from "@/capture/identityDraftState";
import {
  claimIdentityRead,
  isIdentityReadClaimed,
  subscribeIdentityReads,
} from "@/capture/identityReadLedger";
import { buildIdentitySuggestRequest } from "@/capture/identitySuggestRequest";
import { isNetworkFailure } from "@/capture/offline";
import { waitingPrepareCalls } from "@/capture/photoPrepare";

type IdentityFieldSnapshot = {
  fieldPreselect: VisionFieldPreselect;
  suggestions: VisionSuggestions | null;
  catalogMiss: boolean;
};

/** Must outlast Gemini's 15s abort plus poll jitter — a timeout is not a catalog miss. */
const VISION_TIMEOUT_MS = 45_000;
/** Photo prepare gets its own bound, so a slow cold prepare cannot eat the job's budget. */
const IDENTITY_BUILD_BUDGET_MS = 45_000;
const VISION_POLL_INTERVAL_MS = 2_000;
const VISION_IDENTITY_DEBOUNCE_MS = 500;

/**
 * The API clients load on first use, as identitySuggestRequest does with photoBytes: their config
 * pulls in expo-constants, which vitest cannot load, and `runIdentityRead` is tested on its own.
 */
const loadVisionApi = () => import("@/api/vision");
const loadCatalogApi = () => import("@/api/catalog");

const fetchClubSeasons: typeof import("@/api/catalog").fetchClubSeasons = async (...args) =>
  (await loadCatalogApi()).fetchClubSeasons(...args);

/** Release builds keep only error-level JS logs in the simulator os_log. */
export type IdentityRunLog = { info(line: string): void; error(line: string): void };

const defaultIdentityRunLog: IdentityRunLog = {
  info: (line) => console.warn(line),
  error: (line) => console.error(line),
};

export type IdentityReadDeps = {
  draftId: string;
  /**
   * The read the server already started for this stack (a grouping job fed in batches): nothing
   * is built or started, its job is fetched as the app's own would be.
   */
  serverJobId?: string | null;
  buildRequest: () => Promise<VisionSuggestRequest>;
  /** Null when the collector declined Premium. */
  startJob: (payload: VisionSuggestRequest) => Promise<string | null>;
  fetchJob: (jobId: string) => Promise<VisionJobResponse>;
  onJobStarted: (jobId: string) => void;
  applyReady: (job: VisionJobResponse) => Promise<void>;
  settleIdle: () => void;
  /** The read found no network: the API was never reached. */
  onOffline?: () => void;
  log: IdentityRunLog;
  buildBudgetMs?: number;
  jobBudgetMs?: number;
  pollIntervalMs?: number;
};

function identityErrorCode(error: unknown): string {
  // A VisionRequestError, matched by shape so the run never loads the API client.
  if (error instanceof Error && "status" in error && typeof error.status === "number") {
    return `HTTP ${error.status}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * One jersey's identity read: build the request, start the job, poll it, land it. Every way it
 * ends leaves one `[identity]` line; a lost read names its stage before it settles idle.
 */
export async function runIdentityRead({
  draftId,
  serverJobId = null,
  buildRequest,
  startJob,
  fetchJob,
  onJobStarted,
  applyReady,
  settleIdle,
  onOffline,
  log,
  buildBudgetMs = IDENTITY_BUILD_BUDGET_MS,
  jobBudgetMs = VISION_TIMEOUT_MS,
  pollIntervalMs = VISION_POLL_INTERVAL_MS,
}: IdentityReadDeps): Promise<void> {
  const prefix = `[identity] ${draftId}:`;
  let stage: "build" | "start" | "poll" | "apply" = "build";
  let stageStartedAt = Date.now();
  let jobId: string | null = null;
  try {
    let jobStartedAt = Date.now();
    const remaining = () => remainingIdentityBudget(jobStartedAt, jobBudgetMs);
    if (serverJobId) {
      stage = "start";
      jobId = serverJobId;
      log.info(`${prefix} job ${jobId} read by the server`);
    } else {
      const payload = await raceWithTimeout(buildRequest(), buildBudgetMs);
      log.info(
        `${prefix} request built, ${payload.photos.length} photo(s) in ${Date.now() - stageStartedAt} ms`,
      );
      stage = "start";
      jobStartedAt = Date.now();
      stageStartedAt = jobStartedAt;
      jobId = await raceWithTimeout(startJob(payload), remaining());
      if (!jobId) {
        log.info(`${prefix} Premium declined, no job`);
        settleIdle();
        return;
      }
      log.info(`${prefix} job ${jobId} started`);
    }
    onJobStarted(jobId);
    stage = "poll";
    for (;;) {
      if (remaining() <= 0) {
        throw new Error(IDENTITY_TIMEOUT_ERROR);
      }
      const job = await raceWithTimeout(fetchJob(jobId), remaining());
      if (job.status === "pending") {
        await raceWithTimeout(
          new Promise<void>((resolve) => {
            setTimeout(resolve, pollIntervalMs);
          }),
          remaining(),
        ).catch(() => undefined);
        continue;
      }
      if (job.status !== "ready") {
        // Vision finding nothing is an answer, not a fault: only a failed job is an error.
        const line = `${prefix} job ${jobId} ${job.status}`;
        if (job.status === "failed") {
          log.error(line);
        } else {
          log.info(line);
        }
        settleIdle();
        return;
      }
      log.info(`${prefix} job ${jobId} ready`);
      stage = "apply";
      await applyReady(job);
      return;
    }
  } catch (error) {
    const pendingJob = stage === "poll" && jobId ? ` (job ${jobId} still pending)` : "";
    const waiting = stage === "build" ? waitingPrepareCalls() : [];
    const openCalls = waiting.length > 0 ? ` (waiting on ${waiting.join(", ")})` : "";
    log.error(
      `${prefix} lost at ${stage} after ${Date.now() - stageStartedAt} ms: ${identityErrorCode(error)}${pendingJob}${openCalls}`,
    );
    if ((stage === "start" || stage === "poll") && isNetworkFailure(error)) {
      onOffline?.();
    }
    settleIdle();
  }
}

type UseConfirmVisionOptions = {
  accessToken: string | null;
  sessionId: string | undefined;
  draft: CaptureJerseyDraft | null;
  sessionDrafts?: CaptureJerseyDraft[];
  mutate: CaptureSessionMutator;
  jobId: string | null;
  setJobId: (jobId: string | null) => void;
  setSelectedSeasonLabel: (label: string | null) => void;
  onPremiumRequired?: () => Promise<boolean>;
  /** Jerseys this screen leaves alone, such as ones the Collector has already named. */
  skipDraft?: (draft: CaptureJerseyDraft) => boolean;
  /** A read finished, here or on another screen: the saved session may have changed. */
  onReadSaved?: () => void;
  /** Changes when `skipDraft` would answer differently, so the queue looks again. */
  queueKey?: string;
  /** The identity job the server already read for this jersey, if any: fetched, not started. */
  serverJob?: (draft: CaptureJerseyDraft) => string | null;
};

/** Saves on the jersey what its read left to settle, so the next screen does not read again. */
function saveIdentityRead(
  mutate: CaptureSessionMutator,
  draftId: string,
  patch: Partial<DraftIdentityRead>,
): void {
  mutate((current) =>
    updateDraft(current, draftId, (draft) => {
      const read: DraftIdentityRead | undefined = patch.key
        ? { jobId: null, ...EMPTY_IDENTITY_DRAFT_STATE, ...patch, key: patch.key }
        : draft.identityRead && { ...draft.identityRead, ...patch };
      return read ? { ...draft, identityRead: read } : draft;
    }),
  );
}

/**
 * Keeps optional Vision work behind one interface. It owns job start/poll/apply state;
 * callers only render the resolved banner and invoke the returned suggestion actions.
 */
export function useConfirmVision({
  accessToken,
  sessionId,
  draft,
  sessionDrafts = [],
  mutate,
  jobId,
  setJobId,
  setSelectedSeasonLabel,
  onPremiumRequired,
  skipDraft,
  onReadSaved,
  queueKey = "",
  serverJob,
}: UseConfirmVisionOptions) {
  const [polling, setPolling] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // The overview watches no single jersey, and must not take the visible one from Confirm.
  if (draft) {
    setConfirmManualEditsDraft(draft.id);
  }
  // Everything Vision left pending belongs to one jersey. Switching tabs, or another jersey's
  // read starting or landing, must not touch it.
  const [identityStates, setIdentityStates] = useState<IdentityDraftStates>({});
  const patchIdentity = useCallback((draftId: string, patch: Partial<IdentityDraftState>) => {
    setIdentityStates((current) => patchIdentityState(current, draftId, patch));
  }, []);
  const resetIdentity = useCallback((draftId: string) => {
    setIdentityStates((current) => resetIdentityState(current, draftId));
  }, []);
  const { suggestion, applied, catalogMiss, catalogMissHint, seasonOffer } =
    (draft ? identityStates[draft.id] : undefined) ?? identityStateFromDraft(draft);
  const appliedJobId = useRef<string | null>(null);
  const snapshotsByDraftRef = useRef(new Map<string, IdentityFieldSnapshot>());
  const startedIdentityKeysRef = useRef(new Set<string>());
  const sessionDraftsRef = useRef(sessionDrafts);
  sessionDraftsRef.current = sessionDrafts;
  const prevQueueFingerprintRef = useRef<string | null>(null);
  const identityUnmountedRef = useRef(false);
  /** Reads running now, up to IDENTITY_PARALLEL_READS. */
  const identitySlotsRef = useRef<IdentityReadSlots>({ running: 0 });
  /** The latest pump, so a read that ends starts the next with this render's token. */
  const pumpIdentityRef = useRef<() => void>(() => undefined);
  const [inFlightDraftIds, setInFlightDraftIds] = useState<ReadonlySet<string>>(() => new Set());
  /** Jerseys whose identity read has finished, found or not. Drives "Vision fandt ikke trøjen". */
  const [settledDraftIds, setSettledDraftIds] = useState<ReadonlySet<string>>(() => new Set());
  /** Jerseys whose offline screen the collector has left to fill in by hand. */
  const [filledInDraftIds, setFilledInDraftIds] = useState<ReadonlySet<string>>(() => new Set());
  /** Jerseys whose read found no network, until the collector retries. */
  const [offlineDraftIds, setOfflineDraftIds] = useState<ReadonlySet<string>>(() => new Set());
  /** Bumped by a retry, so the queue runs again for photos that have not changed. */
  const [retryCount, setRetryCount] = useState(0);
  /** Run keys that finished here, found or not. A jersey whose photos change gets a new key. */
  const [settledKeys, setSettledKeys] = useState<ReadonlySet<string>>(() => new Set());
  const skipDraftRef = useRef(skipDraft);
  skipDraftRef.current = skipDraft;
  const serverJobRef = useRef(serverJob);
  serverJobRef.current = serverJob;
  const onReadSavedRef = useRef(onReadSaved);
  onReadSavedRef.current = onReadSaved;
  /** No token means paused: nothing new is read, also not by a loop already running. */
  const activeRef = useRef(false);
  activeRef.current = Boolean(accessToken);
  /** Bumped when another screen's read ends, so a jersey that was left to it is looked at. */
  const [elsewhereCount, setElsewhereCount] = useState(0);
  const ownReadsRef = useRef(new Set<string>());

  useEffect(
    () =>
      subscribeIdentityReads((key) => {
        onReadSavedRef.current?.();
        // Our own reads are followed by our own loop.
        if (!ownReadsRef.current.has(key)) {
          setElsewhereCount((count) => count + 1);
        }
      }),
    [],
  );

  /** The next jersey this screen may read now. */
  const nextDraft = useCallback(
    () =>
      nextQueuedIdentityDraft(
        sessionDraftsRef.current.filter(
          (entry) =>
            !skipDraftRef.current?.(entry) && !isIdentityReadClaimed(identityRunKey(entry)),
        ),
        startedIdentityKeysRef.current,
      ),
    [],
  );

  const applySuggestions = useCallback(
    async (job: VisionJobResponse, targetDraftId?: string, readKey?: string) => {
      if (job.status !== "ready" || !sessionId) {
        return;
      }

      const currentDraftId = targetDraftId ?? draftRef.current?.id;
      if (!currentDraftId) {
        return;
      }

      if (job.jobId) {
        appliedJobId.current = job.jobId;
      }

      const snapshot: IdentityFieldSnapshot = {
        fieldPreselect: job.fieldPreselect ?? {},
        suggestions: job.suggestions ?? null,
        catalogMiss: job.catalogMiss === true,
      };
      snapshotsByDraftRef.current.set(currentDraftId, snapshot);

      let landed: Partial<IdentityDraftState> = {};
      await landIdentityResult({
        job,
        targetDraftId: currentDraftId,
        activeDraftId: () => draftRef.current?.id ?? null,
        accessToken,
        mutate,
        patchIdentity: (id, patch) => {
          landed = { ...landed, ...patch };
          patchIdentity(id, patch);
        },
        setSelectedSeasonLabel,
        fetchSeasons: fetchClubSeasons,
        manualEdits: () => confirmManualEditMask(currentDraftId),
      });
      if (readKey) {
        saveIdentityRead(mutate, currentDraftId, { ...landed, key: readKey, jobId: job.jobId });
      }
    },
    [accessToken, mutate, sessionId, patchIdentity, setSelectedSeasonLabel],
  );
  const applySuggestionsRef = useRef(applySuggestions);
  applySuggestionsRef.current = applySuggestions;

  const draftId = draft?.id ?? null;
  const queueFingerprint = identityQueueFingerprint(sessionDrafts);

  const activeInFlight = draftId !== null && inFlightDraftIds.has(draftId);
  useEffect(() => {
    setPolling(activeInFlight);
  }, [activeInFlight]);

  useEffect(() => {
    identityUnmountedRef.current = false;
    return () => {
      identityUnmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    // A retry is a new queue even though the photos have not changed.
    const attempt = queueFingerprint
      ? `${retryCount}.${elsewhereCount}.${queueKey}|${queueFingerprint}`
      : "";
    const previousFingerprint = prevQueueFingerprintRef.current;
    prevQueueFingerprintRef.current = attempt;

    if (!accessToken) {
      // Paused: the same queue is looked at again once there is a token.
      prevQueueFingerprintRef.current = null;
      return;
    }

    if (
      !shouldAttemptIdentityQueue({
        hasAccessToken: true,
        queueFingerprint: attempt,
        previousFingerprint,
      })
    ) {
      return;
    }

    const startJob = async (payload: VisionSuggestRequest) => {
      const { startVisionSuggest, VisionPremiumRequiredError } = await loadVisionApi();
      return startVisionSuggest(accessToken, payload).catch(async (error) => {
        if (!(error instanceof VisionPremiumRequiredError)) {
          throw error;
        }
        const granted = (await onPremiumRequired?.()) === true;
        if (!granted) {
          return null;
        }
        return startVisionSuggest(accessToken, payload);
      });
    };

    /** Claims the next jersey and starts its read; null when there is none to read now. */
    const startQueuedDraft = (): Promise<void> | null => {
      const next = nextDraft();
      if (!next) {
        return null;
      }
      const key = identityRunKey(next);
      const release = claimIdentityRead(key);
      if (!release) {
        return null;
      }
      ownReadsRef.current.add(key);
      startedIdentityKeysRef.current.add(key);
      snapshotsByDraftRef.current.delete(next.id);
      setInFlightDraftIds((current) => withDraftId(current, next.id));
      const syncChrome = () => shouldSyncIdentityChrome(next.id, draftRef.current?.id ?? null);
      resetIdentity(next.id);
      resetConfirmManualEdits(next.id);
      if (syncChrome()) {
        setJobId(null);
        appliedJobId.current = null;
        setSelectedSeasonLabel(null);
        setPolling(true);
      }
      const settleIdle = () => {
        const snapshot = identitySettledSnapshot();
        snapshotsByDraftRef.current.set(next.id, snapshot);
      };
      return runIdentityRead({
        draftId: next.id,
        serverJobId: serverJobRef.current?.(next) ?? null,
        buildRequest: () =>
          buildIdentitySuggestRequest(
            sessionDraftsRef.current.find((entry) => entry.id === next.id) ?? next,
          ),
        startJob,
        fetchJob: async (nextJobId) =>
          (await loadVisionApi()).fetchVisionJob(accessToken, nextJobId),
        onJobStarted: (nextJobId) => {
          if (syncChrome()) {
            setJobId(nextJobId);
            setPolling(true);
          }
        },
        applyReady: (job) => applySuggestionsRef.current(job, next.id, key),
        settleIdle,
        onOffline: () => setOfflineDraftIds((current) => new Set(current).add(next.id)),
        log: defaultIdentityRunLog,
      }).finally(() => {
        release();
        ownReadsRef.current.delete(key);
        setSettledKeys((current) => new Set(current).add(key));
        setSettledDraftIds((current) => new Set(current).add(next.id));
        setInFlightDraftIds((current) => withoutDraftId(current, next.id));
        if (syncChrome()) {
          setPolling(false);
        }
      });
    };

    const pump = () => {
      if (identityUnmountedRef.current || !activeRef.current) {
        return;
      }
      pumpIdentityReads(identitySlotsRef.current, IDENTITY_PARALLEL_READS, startQueuedDraft, () =>
        pumpIdentityRef.current(),
      );
    };
    pumpIdentityRef.current = pump;

    // A burst of new piles settles before the first read starts; later changes go straight on.
    if (identitySlotsRef.current.running === 0) {
      setTimeout(() => pumpIdentityRef.current(), VISION_IDENTITY_DEBOUNCE_MS);
    } else {
      pump();
    }
  }, [
    accessToken,
    elsewhereCount,
    nextDraft,
    onPremiumRequired,
    queueFingerprint,
    queueKey,
    resetIdentity,
    retryCount,
    setJobId,
    setSelectedSeasonLabel,
  ]);

  useEffect(() => {
    if (!accessToken || !jobId || !polling) {
      return;
    }

    let cancelled = false;
    const startedAt = Date.now();
    const poll = async () => {
      if (Date.now() - startedAt >= VISION_TIMEOUT_MS) {
        if (!cancelled) {
          setPolling(false);
        }
        return;
      }

      try {
        const { fetchVisionJob } = await loadVisionApi();
        const job = await fetchVisionJob(accessToken, jobId);
        if (cancelled || job.status === "pending") {
          return;
        }

        setPolling(false);
        if (job.status !== "ready") {
          return;
        }
        if (appliedJobId.current === job.jobId) {
          return;
        }
        if (!draftId || !activeInFlight) {
          return;
        }
        await applySuggestions(job, draftId);
      } catch {
        if (!cancelled) {
          setPolling(false);
        }
      }
    };

    const interval = setInterval(() => void poll(), VISION_POLL_INTERVAL_MS);
    void poll();

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [accessToken, activeInFlight, applySuggestions, draftId, jobId, polling]);

  const applySuggestion = useCallback(async () => {
    if (!suggestion?.suggestions || !accessToken || !draftRef.current) {
      return;
    }
    const ownerDraftId = draftRef.current.id;

    const suggestions = suggestion.suggestions;
    mutate((current) => {
      let next = current;
      if (suggestions.clubId && suggestions.clubLabel) {
        next = setDraftCatalogSide(next, next.activeDraftId, {
          id: suggestions.clubId,
          label: suggestions.clubLabel,
          kind: "club",
        });
      }
      if (suggestions.nationalTeamId && suggestions.nationalTeamLabel) {
        next = setDraftCatalogSide(next, next.activeDraftId, {
          id: suggestions.nationalTeamId,
          label: suggestions.nationalTeamLabel,
          kind: "national_team",
        });
      }
      if (suggestions.seasonId) {
        next = setDraftSeason(
          next,
          next.activeDraftId,
          suggestions.seasonId,
          suggestions.seasonLabel,
        );
      }
      if (suggestions.seasonLabel) {
        setSelectedSeasonLabel(suggestions.seasonLabel);
      }
      if (suggestions.type) {
        next = selectDraftKitType(next, next.activeDraftId, suggestions.type);
      }
      if (suggestions.playerId && suggestions.playerLabel) {
        next = setDraftPlayer(next, next.activeDraftId, {
          id: suggestions.playerId,
          name: suggestions.playerLabel,
          number: suggestions.playerNumber ?? "",
        });
      }
      if (suggestions.patchId && suggestions.patchLabel) {
        next = setDraftBadge(next, next.activeDraftId, {
          id: suggestions.patchId,
          label: suggestions.patchLabel,
        });
      }
      return next;
    });

    const sideId = catalogSideId(suggestions);
    if (sideId) {
      try {
        await fetchClubSeasons(accessToken, sideId);
      } catch {
        // Season list is a Data drill convenience — Brug already wrote the draft.
      }
    }
    const used = {
      suggestion: null,
      applied: true,
      catalogMiss: false,
      catalogMissHint: null,
      seasonOffer: seasonOfferFromAccepted(suggestions),
    };
    patchIdentity(ownerDraftId, { ...identityStateFromDraft(draftRef.current), ...used });
    saveIdentityRead(mutate, ownerDraftId, used);
  }, [accessToken, mutate, patchIdentity, setSelectedSeasonLabel, suggestion]);

  const retryOffline = () => {
    const current = draftRef.current;
    if (!current) {
      return;
    }
    // The collector asked for this read again, so its run key is given back to the queue.
    startedIdentityKeysRef.current.delete(identityRunKey(current));
    setSettledDraftIds((ids) => new Set([...ids].filter((entry) => entry !== current.id)));
    setOfflineDraftIds((ids) => new Set([...ids].filter((entry) => entry !== current.id)));
    setRetryCount((count) => count + 1);
  };

  return {
    /** The active jersey's read found no network. */
    unreached: draftId !== null && offlineDraftIds.has(draftId),
    /** Say so with the offline screen, until the collector chooses to fill the jersey in. */
    offline: draftId !== null && offlineDraftIds.has(draftId) && !filledInDraftIds.has(draftId),
    retryOffline,
    dismissOffline: () => {
      const id = draftRef.current?.id;
      if (id) {
        setFilledInDraftIds((current) => new Set(current).add(id));
      }
    },
    suggestion,
    catalogMiss,
    catalogMissHint,
    /** An identity read is running for the active jersey. */
    analyzing: polling,
    /** Vision, not the collector, filled the active jersey's facts. */
    filledByVision: applied,
    /** Vision found the active jersey's side but not its season. */
    seasonOffer,
    /** Also the jerseys whose read was saved by an earlier visit or another screen. */
    settledDraftIds: new Set([
      ...settledDraftIds,
      ...sessionDrafts.filter((entry) => !isIdentityReadNeeded(entry)).map((entry) => entry.id),
    ]),
    settledKeys,
    /** The jerseys whose read is running now, on any tab. */
    inFlightDraftIds,
    applySuggestion,
    dismissSuggestion: () => {
      const current = draftRef.current;
      if (current) {
        patchIdentity(current.id, { ...identityStateFromDraft(current), suggestion: null });
        saveIdentityRead(mutate, current.id, { suggestion: null });
      }
    },
  };
}
