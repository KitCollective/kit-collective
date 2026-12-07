import type { JerseyCondition, JerseySize } from "@kit/domain";
import { useFocusEffect, useRouter } from "expo-router";
import type { ComponentRef } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  type LayoutRectangle,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useAuth } from "@/auth/AuthProvider";
import { firstUnsavedDraftId, pendingUploadFailures } from "@/capture/captureOverview";
import {
  addJerseyDraft,
  applySharedCondition,
  applySharedSize,
  markOverviewSession,
  switchSingleToBulkBind,
} from "@/capture/captureSession";
import type { CaptureSessionState } from "@/capture/captureSessionTypes";
import { resolveVisionEnabled } from "@/capture/chooserVision";
import { visionMatcherRemainingToOutOfQuota } from "@/capture/confirmVisionQuota";
import { growingPileId } from "@/capture/groupingPrepare";
import { identityRunKey } from "@/capture/identityDraftQueue";
import { visionRequestToken } from "@/capture/identitySuggestRequest";
import { leaveOverviewSession, unparkSessionById } from "@/capture/parkedSession";
import { handOffPrepare } from "@/capture/prepareHandoff";
import { type PrepareProgress, prepareView } from "@/capture/preparePhotos";
import { SortingConditionPanel } from "@/capture/sorting-condition-panel";
import { identityReadWaits, sortingReadIds } from "@/capture/sortingPiles";
import { useAt } from "@/capture/stage-clock";
import { type CardStart, StageFinale } from "@/capture/stage-finale";
import {
  FINALE_CARDS,
  type FinaleJersey,
  type FinaleOutcome,
  finaleJerseys,
  finaleOutcome,
  finalePlan,
  finaleTiming,
  finaleView,
  unfinishedJerseys,
} from "@/capture/stage-finale-model";
import { StageHeader } from "@/capture/stage-header";
import { leaveTap, stageBack } from "@/capture/stage-leave";
import { StageLeaveSheet } from "@/capture/stage-leave-sheet";
import { StageRows } from "@/capture/stage-rows";
import { StageRowsDock, StageSidePicker, useStageRowActions } from "@/capture/stage-rows-host";
import { rowEvents, rowFlights, stageRowsView } from "@/capture/stage-rows-model";
import { layoutFor, StageScene, type StageStack } from "@/capture/stage-scene";
import {
  cycleBoundaryAfter,
  growOrder,
  nextSheet,
  pickedFlights,
  rowsCounter,
  STAGE_HAPTICS,
  type StageBeat,
  type StageSheet,
  stackFlights,
  stageFlowStep,
  stageText,
  stageTiming,
  waitLineShown,
} from "@/capture/stageBeats";
import {
  type Beat,
  type BeatOptions,
  type BeatPace,
  beatEndsAt,
  beginBeat,
  nextChangeAt,
  receive,
  rowsHaveEnough,
  STAGE_PACE,
  type StageEvent,
  tick,
} from "@/capture/stageChoreographer";
import { useConfirmGrouping } from "@/capture/use-confirm-grouping";
import {
  serverReadJob,
  serverReadsKey,
  serverReadWaits,
} from "@/capture/use-confirm-grouping-reads";
import { useConfirmVision } from "@/capture/use-confirm-vision";
import { useHangUp } from "@/capture/use-hang-up";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { usePushState } from "@/notify/use-push-state";
import { stickySize } from "@/prefs/stickySizeStore";
import { useVisionSwitch } from "@/prefs/vision-switch-device";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { Screen } from "@/ui";

/** A mounted View, as a ref holds it. */
type ViewNode = ComponentRef<typeof View>;

const COLLECTION_ROUTE = "/(tabs)/collection";
/** The sheet over the stage never takes more than this share of the screen; the pile stays seen. */
const SHEET_MAX_SHARE = 0.55;

type StageScreenProps = {
  /** The picked photos: library ids from the app's own picker, else the session's files. */
  thumbs: readonly string[];
  /** How far the picker has copied the photos, while the session is being built. */
  exported: PrepareProgress | null;
  /** The capture session, once the picked photos have become one. */
  sessionId: string | null;
  /**
   * `rows`: a session the Collector left and comes back to from the push "Dine trøjer er klar".
   * Its photos are up and grouped: the stage opens at beat 4.
   */
  opensAt?: "rows";
};

/** One choreographer beat in React state: `send` feeds backend news, timers meter the rest. */
function useMeteredBeat<T>() {
  const [beat, setBeat] = useState<Beat<T> | null>(null);
  const ref = useRef(beat);
  const commit = useCallback((next: Beat<T>) => {
    ref.current = next;
    setBeat(next);
  }, []);
  const start = useCallback(
    (pace: BeatPace, options: BeatOptions) => commit(beginBeat<T>(pace, Date.now(), options)),
    [commit],
  );
  const send = useCallback(
    (events: StageEvent<T> | readonly StageEvent<T>[]) => {
      const current = ref.current;
      if (current) {
        const next = receive(current, events, Date.now());
        if (next !== current) {
          commit(next);
        }
      }
    },
    [commit],
  );
  useAt(beat ? nextChangeAt(beat) : null, () => {
    const current = ref.current;
    if (current) {
      commit(tick(current, Date.now()));
    }
  });
  return { beat, start, send };
}

/** The jersey's side, once Vision or the Collector has given one. */
function sideOf(draft: CaptureSessionState["drafts"][number]): string | null {
  return draft.clubLabel ?? draft.nationalTeamLabel;
}

/**
 * The add flow's one stage, beats 1–5 (design system, "Revision 2026-12-03 · Ét flow"): the picked
 * photos fly onto one pile, the pile breathes while they are made ready, a sheet asks condition
 * and size while Vision groups them, they fly into one stack per jersey, and the stacks become
 * rows that resolve as Vision reads them. The backend runs at its own pace; the choreographer
 * meters what reaches the screen, and each beat ends once its moves have played, its loop is at a
 * cycle boundary, and either its backend step is done or the next beat has enough to show
 * (rule 4, "Revision 2026-12-04 · upload først, løbende trøjer"): the stacks come with the first
 * stacks grouped, the rows at 3 read jerseys, and the rest land through the queue below.
 * "Hæng N trøjer op" starts beat 5 on the same stage: the rows let go, the ready jerseys gather while they are saved, and the stack fans out
 * to the number really saved (`stage-finale.tsx`).
 */
export function StageScreen({
  thumbs: pickedThumbs,
  exported,
  sessionId,
  opensAt,
}: StageScreenProps) {
  const router = useRouter();
  const theme = useKitTheme();
  const reduceMotion = useReduceMotion();
  const timing = useMemo(() => stageTiming(theme.motion), [theme.motion]);
  const [thumbs] = useState(() => [...pickedThumbs]);
  const total = thumbs.length;
  const picked = useMemo(() => pickedFlights(total, timing), [timing, total]);

  // The tap on "Sortér" in the app's own picker mounts the stage with the picker's copying
  // progress; its light impact plays now, the frame the photos lift (design lock, "Haptics").
  // A stage built after the system picker has no such tap in this frame, so it stays quiet.
  const [sortTapped] = useState(() => exported !== null);
  const sortPlayedRef = useRef(false);
  useEffect(() => {
    if (sortTapped && !sortPlayedRef.current) {
      sortPlayedRef.current = true;
      performHaptic(theme, STAGE_HAPTICS.sort);
    }
  }, [sortTapped, theme]);

  // Vision and the session, as the overview runs them.
  const { accessToken: sessionToken, entitlement, requestPremiumAccess } = useAuth();
  const visionRemembered = useVisionSwitch();
  const visionEnabled = resolveVisionEnabled(visionRemembered, entitlement?.visionMatcher);
  const accessToken = visionRequestToken(sessionToken, visionEnabled);
  const visionOn =
    Boolean(accessToken) && !visionMatcherRemainingToOutOfQuota(entitlement?.visionMatcher);
  const { state, mutate, refresh } = usePersistedCaptureSession(sessionId ?? undefined);
  const [preparedFrom] = useState(() => exported);
  const grouping = useConfirmGrouping({
    accessToken,
    sessionId: sessionId ?? undefined,
    state,
    mutate,
    reduceMotion,
    preparedFrom: exported ?? preparedFrom,
  });
  const growing = state ? growingPileId(state, { analyzing: grouping.analyzing }) : null;
  // The server reads each stack as it is grouped (slice 3): the stage starts no read of its own
  // for those, and lands each from the server's job once it has an answer.
  const { stackReads, readsOpen } = grouping;
  const vision = useConfirmVision({
    accessToken: visionOn ? accessToken : null,
    sessionId: sessionId ?? undefined,
    draft: null,
    sessionDrafts: state?.drafts ?? [],
    mutate,
    jobId: null,
    setJobId: noop,
    setSelectedSeasonLabel: noop,
    onPremiumRequired: requestPremiumAccess,
    skipDraft: (draft) =>
      identityReadWaits(draft, growing) ||
      serverReadWaits(draft.id, { reads: stackReads, readsOpen }),
    queueKey: `${growing ?? ""}|${readsOpen}|${serverReadsKey(stackReads)}`,
    serverJob: (draft) => serverReadJob(draft.id, stackReads),
    onReadSaved: refresh,
  });

  // The session is the stage's (and then the overview's) from here on, not a parked one.
  const claimedRef = useRef(false);
  useEffect(() => {
    if (!sessionId || !state || claimedRef.current) {
      return;
    }
    claimedRef.current = true;
    mutate(markOverviewSession);
    unparkSessionById(sessionId);
  }, [mutate, sessionId, state]);

  // What the backend has done so far.
  const sawPrepareRef = useRef(false);
  if (grouping.prepare) {
    sawPrepareRef.current = true;
  }
  const preparing = grouping.prepare ?? exported ?? preparedFrom;
  const readyCount = preparing ? prepareView(preparing).done : 0;
  const prepared = sawPrepareRef.current && grouping.prepare === null;
  const grouped = prepared && !grouping.analyzing;
  // The stacks grouped so far: the server groups while photos still go up (slice 2).
  const formedKeys = (state?.drafts ?? [])
    .filter((draft) => draft.photos.length > 0)
    .map((draft) => draft.id);
  const formedKey = formedKeys.join(",");
  const firstStacks = formedKeys.length > 0;
  // Until grouping is over, photos without a stack are only photos not grouped yet.
  const looseUris = grouping.analyzing ? [] : (state?.unboundUris ?? []);

  // Back from the push: the photos are up and grouped, so the stage opens at its rows.
  const [resumed] = useState(() => opensAt === "rows" && state !== null);
  const [resumedStacks] = useState(() =>
    resumed && state ? state.drafts.filter((draft) => draft.photos.length > 0) : [],
  );
  const [stage, setStage] = useState<{ beat: StageBeat; at: number }>(() => ({
    beat: resumed ? "stacks" : "picked",
    at: Date.now(),
  }));
  const goTo = useCallback((beat: StageBeat) => setStage({ beat, at: Date.now() }), []);
  const loopStartedAt = useRef<number | null>(null);

  // Beat 1: "x af N i bunken" counts evenly while the photos land.
  const pickedCount = useMeteredBeat<never>();
  const sendPicked = pickedCount.send;
  useEffect(() => {
    pickedCount.start(
      { floorMs: timing.stagger, budgetMs: picked.endsAt, minOnScreenMs: 0, cycleMs: null },
      { total, reduced: timing.reduced },
    );
  }, [picked.endsAt, pickedCount.start, timing.reduced, timing.stagger, total]);
  const firstLanding = (picked.flyAt[0] ?? 0) + (timing.reduced ? timing.fade : timing.fly);
  useAt(stage.at + firstLanding, () => {
    sendPicked([{ type: "progress", count: total }, { type: "done" }]);
  });
  const pickedEnds = pickedCount.beat ? beatEndsAt(pickedCount.beat) : null;
  useAt(
    stage.beat === "picked" && pickedEnds !== null
      ? Math.max(pickedEnds, stage.at + picked.endsAt)
      : null,
    () => {
      loopStartedAt.current = timing.reduced ? null : Date.now();
      goTo("prepare");
    },
  );

  // Beat 2: photos counted ready while the pile breathes.
  const prepareBeat = useMeteredBeat<never>();
  const startPrepare = prepareBeat.start;
  const sendPrepare = prepareBeat.send;
  useEffect(() => {
    if (stage.beat === "prepare") {
      startPrepare(STAGE_PACE.prepare, {
        total,
        reduced: timing.reduced,
        loopStartedAt: loopStartedAt.current ?? undefined,
      });
    }
  }, [stage.beat, startPrepare, timing.reduced, total]);
  const prepareStarted = prepareBeat.beat !== null;
  useEffect(() => {
    if (!prepareStarted) {
      return;
    }
    const events: StageEvent<never>[] = [{ type: "progress", count: readyCount }];
    if (prepared || grouping.failed) {
      events.push({ type: "done" });
    }
    if (firstStacks) {
      events.push({ type: "enough" });
    }
    sendPrepare(events);
  }, [firstStacks, grouping.failed, prepareStarted, prepared, readyCount, sendPrepare]);
  const prepareEnds =
    stage.beat === "prepare" && prepareBeat.beat ? beatEndsAt(prepareBeat.beat) : null;
  useAt(prepareEnds, () => goTo("finding"));

  // Beat 3 while grouping runs: the pile breathes on, the sheet asks, a line after 5 s.
  const [sheet, setSheet] = useState<StageSheet>("condition");
  const [now, setNow] = useState(() => Date.now());
  const findingSince = stage.beat === "finding" ? stage.at : null;
  useAt(findingSince === null ? null : findingSince + 5000, () => setNow(Date.now()));
  const [groupedAt, setGroupedAt] = useState<number | null>(null);
  useEffect(() => {
    if (
      stage.beat === "finding" &&
      (grouped || grouping.failed || firstStacks) &&
      groupedAt === null
    ) {
      setGroupedAt(Date.now());
    }
  }, [firstStacks, groupedAt, grouped, grouping.failed, stage.beat]);
  const findingEnds =
    groupedAt === null
      ? null
      : cycleBoundaryAfter({
          loopStartedAt: loopStartedAt.current,
          cycleMs: timing.cycle,
          now: groupedAt,
        });

  // Hand over to the overview, which reads and hangs up the jerseys (beats 4 and 5).
  const handedOffRef = useRef(false);
  const handOff = useCallback(() => {
    if (!sessionId || handedOffRef.current) {
      return;
    }
    handedOffRef.current = true;
    handOffPrepare(null);
    router.replace({ pathname: "/(capture)/overview", params: { sessionId } });
  }, [router, sessionId]);

  // Every stack in the order it first showed; later ones only join below.
  const [order, setOrder] = useState<readonly string[] | null>(() =>
    resumed ? resumedStacks.map((draft) => draft.id) : null,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new stack is news.
  useEffect(() => {
    setOrder((current) => (current ? growOrder(current, formedKeys) : current));
  }, [formedKey]);
  const rowKeys = order ?? [];

  // Beat 3 once the first stacks are grouped: the stacks as they were then; their names land
  // later, and stacks grouped later join beat 4 as rows below.
  const [stacked, setStacked] = useState<{
    keys: string[];
    counts: number[];
    loose: string[];
  } | null>(() =>
    resumed
      ? {
          keys: resumedStacks.map((draft) => draft.id),
          counts: resumedStacks.map((draft) => draft.photos.length),
          loose: [],
        }
      : null,
  );
  useAt(findingEnds, () => {
    if (grouping.failed || !state) {
      handOff();
      return;
    }
    const formed = state.drafts.filter((draft) => draft.photos.length > 0);
    const keys = formed.map((draft) => draft.id);
    setStacked({
      keys,
      counts: formed.map((draft) => draft.photos.length),
      loose: grouping.analyzing ? [] : [...state.unboundUris],
    });
    setOrder(keys);
    goTo("stacks");
  });

  const drafts = state?.drafts ?? [];
  const stackDrafts = (stacked?.keys ?? []).flatMap((key) => {
    const draft = drafts.find((entry) => entry.id === key);
    return draft ? [draft] : [];
  });
  // The plan is made once, when the stacks form.
  const plan = useMemo(
    () =>
      stacked
        ? stackFlights(stacked.counts, stacked.loose.length, timing)
        : { flights: [], endsAt: 0 },
    [stacked, timing],
  );

  const names = useMeteredBeat<string>();
  const startNames = names.start;
  const sendNames = names.send;
  const stackCount = stacked?.keys.length ?? 0;
  useEffect(() => {
    if (stage.beat === "stacks") {
      startNames(STAGE_PACE.stacks, { total: stackCount, reduced: timing.reduced });
    }
  }, [stackCount, stage.beat, startNames, timing.reduced]);
  const namesStarted = names.beat !== null;
  const nameEvents: StageEvent<string>[] = stackDrafts.flatMap((draft): StageEvent<string>[] => {
    const side = sideOf(draft);
    if (side) {
      return [{ type: "answer", key: draft.id, value: side }];
    }
    return vision.settledKeys.has(identityRunKey(draft)) ? [{ type: "failed", key: draft.id }] : [];
  });
  const nameKey = nameEvents.map((event) => ("key" in event ? event.key : "")).join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: only new names are news.
  useEffect(() => {
    if (namesStarted && nameEvents.length > 0) {
      sendNames(nameEvents);
    }
  }, [nameKey, namesStarted, sendNames]);
  const namesEnd = stage.beat === "stacks" && names.beat ? beatEndsAt(names.beat) : null;

  // Beat 4: the stacks become rows in place, and each row resolves as its read lands.
  const [rowsAt, setRowsAt] = useState<number | null>(() => (resumed ? Date.now() : null));
  useAt(rowsAt === null ? namesEnd : null, () => setRowsAt(Date.now()));
  const rowPlan = useMemo(
    () => rowFlights(stackCount + (stacked && stacked.loose.length > 0 ? 1 : 0), timing),
    [stackCount, stacked, timing],
  );
  const rowsBeat = useMeteredBeat<string>();
  const startRows = rowsBeat.start;
  const sendRows = rowsBeat.send;
  useAt(rowsAt === null ? null : rowsAt + rowPlan.endsAt, () =>
    startRows(STAGE_PACE.rows, { total: rowKeys.length, reduced: timing.reduced }),
  );
  const rowsStarted = rowsBeat.beat !== null;
  const reading = sortingReadIds(drafts, {
    visionOn,
    settledKeys: vision.settledKeys,
    inFlightDraftIds: vision.inFlightDraftIds,
  });
  const rowNews = rowEvents(drafts, {
    keys: rowKeys,
    reading,
    done: !grouping.analyzing && rowKeys.every((key) => !reading.has(key)),
  });
  const rowNewsKey = rowNews.map((event) => ("key" in event ? event.key : event.type)).join(",");
  // Beat 4 comes once the stacks have flown and 3 jerseys are read (or all, if fewer).
  const readCount = rowNews.filter((event) => event.type !== "done").length;
  const planPlayed = stage.beat === "stacks" && now >= stage.at + plan.endsAt;
  const rowsReady =
    planPlayed &&
    rowsHaveEnough({ read: readCount, total: rowKeys.length, final: !grouping.analyzing });
  useEffect(() => {
    if (namesStarted && rowsReady) {
      sendNames({ type: "enough" });
    }
  }, [namesStarted, rowsReady, sendNames]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only new answers are news.
  useEffect(() => {
    if (rowsStarted && rowNews.length > 0) {
      sendRows(rowNews);
    }
  }, [rowNewsKey, rowsStarted, sendRows]);
  const { actions: rowActions, sidePicker } = useStageRowActions({ sessionId, mutate });
  const sidePickerHint =
    drafts.find((draft) => draft.id === sidePicker.draftKey)?.identityRead?.catalogMissHint ?? null;
  const hang = useHangUp({ sessionId: sessionId ?? undefined, accessToken: sessionToken, mutate });

  // Beat 5: the Collector's tap hangs the ready jerseys up, on this same stage.
  const fTiming = useMemo(() => finaleTiming(theme.motion), [theme.motion]);
  const [finale, setFinale] = useState<{
    tapAt: number;
    jerseys: FinaleJersey[];
    sent: ReadonlySet<string>;
    rows: number;
    starts: Record<string, CardStart> | null;
  } | null>(null);
  const photoRefs = useRef(new Map<string, ViewNode>());
  const areaRef = useRef<ViewNode>(null);
  const [rowsGone, setRowsGone] = useState(false);
  // A retry keeps the moment as it stands; only a first run waits for the saves.
  const lastOutcome = useRef<FinaleOutcome | null>(null);
  const outcomeNow = finaleOutcome(hang.batch, hang.hanging);
  if (outcomeNow) {
    lastOutcome.current = outcomeNow;
  }
  const outcome = finale ? (outcomeNow ?? lastOutcome.current) : null;

  // Back from the season check, the side picker or the sorting place: pick up what changed there.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // The stage's size, so the rows start where beat 3 left the stacks.
  const [area, setArea] = useState<LayoutRectangle | null>(null);

  const landed = new Map((names.beat?.landed ?? []).map((landing) => [landing.key, landing]));
  const stacks: StageStack[] | null = stacked
    ? [
        ...stackDrafts.map((draft) => {
          const landing = landed.get(draft.id);
          return {
            key: draft.id,
            uris: draft.photos.map((photo) => photo.uri),
            name: landing?.outcome === "read" ? landing.value : null,
            unknown: landing?.outcome === "unknown",
            loose: false,
          };
        }),
        ...(stacked.loose.length > 0
          ? [{ key: "loose", uris: stacked.loose, name: null, unknown: false, loose: true }]
          : []),
      ]
    : null;

  // The Collector's answers go to every jersey, now and as more are found.
  const answerCondition = (condition: JerseyCondition) =>
    mutate((current) => applySharedCondition(current, condition));
  const answerSize = (size: JerseySize) => {
    mutate((current) => applySharedSize(current, size));
    setSheet((current) => nextSheet(current, "done"));
  };

  const leave = useCallback(() => {
    if (!sessionId || handedOffRef.current) {
      return;
    }
    handedOffRef.current = true;
    handOffPrepare(null);
    leaveOverviewSession(sessionId);
    router.dismissTo(COLLECTION_ROUTE);
  }, [router, sessionId]);

  // Back is "Luk" until every photo is up; then "Gå ud – vi giver besked", once push is on.
  const { push, turnOn } = usePushState();
  const uploaded = resumed || (prepared && !grouping.failed);
  const back = stageBack({ uploaded, working: readsOpen, push });
  const [asking, setAsking] = useState(false);
  const tapBack = useCallback(() => {
    if (leaveTap({ back, push }) === "ask") {
      setAsking(true);
      return;
    }
    leave();
  }, [back, leave, push]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      tapBack();
      return true;
    });
    return () => subscription.remove();
  }, [tapBack]);

  const sortByHand = () => {
    if (!sessionId || handedOffRef.current) {
      return;
    }
    grouping.stop();
    mutate((current) =>
      firstUnsavedDraftId(current)
        ? current
        : addJerseyDraft(switchSingleToBulkBind(current), { defaultSize: stickySize.get() }),
    );
    handedOffRef.current = true;
    handOffPrepare(null);
    router.replace({ pathname: "/(capture)/overview", params: { sessionId } });
    router.push({ pathname: "/(capture)/confirm", params: { sessionId } });
  };

  // Photos that have reached a stack: the progress bar fills with the work done.
  const placed =
    stage.beat === "stacks" && now >= stage.at + plan.endsAt && stacked
      ? stacked.counts.reduce((sum, photos) => sum + photos, 0) + stacked.loose.length
      : 0;
  useAt(stage.beat === "stacks" ? stage.at + plan.endsAt : null, () => setNow(Date.now()));
  const count =
    stage.beat === "picked"
      ? (pickedCount.beat?.count ?? 0)
      : stage.beat === "prepare"
        ? (prepareBeat.beat?.count ?? 0)
        : total;
  const text = stageText({
    beat: stage.beat,
    total,
    count,
    stacks: Math.max(stackCount, rowKeys.length),
    loose: stacked?.loose.length ?? 0,
  });
  const line =
    stage.beat === "prepare"
      ? copy.capture.stage.uploadFirst
      : waitLineShown({ findingSince, now }) && stage.beat === "finding"
        ? copy.capture.stage.waitLine
        : undefined;
  const sheetUp =
    rowsAt === null && (stage.beat === "finding" || stage.beat === "stacks") && sheet !== "closed";
  const rowsView =
    rowsAt !== null && state && stacked
      ? stageRowsView(state, {
          keys: rowKeys,
          landed: rowsBeat.beat?.landed ?? [],
          loose: looseUris,
          failedUris: pendingUploadFailures(grouping.uploadFailed, state),
        })
      : null;
  const stackLayout =
    area && stacks ? layoutFor(theme, area.width, area.height, stacks.length) : null;
  // Where each stack stood, by key: rows grouped after beat 3 have none and fade in below.
  const originByKey = new Map(
    stackLayout
      ? (stacks ?? []).map((stack, index) => [
          stack.key,
          {
            slot: stackLayout.stackSlot(index),
            width: stackLayout.style.cardWidth * stackLayout.stackScale,
          },
        ])
      : [],
  );
  // Back from the push no stack was on screen: the rows fade in where they stand.
  const origins = rowsView
    ? [...rowsView.rows.map((row) => row.key), "loose"].map((key) =>
        resumed ? null : (originByKey.get(key) ?? null),
      )
    : [];
  const rowsCounterText = rowsView
    ? rowsCounter({
        read: rowsView.step.done,
        total: rowsView.step.total,
        sides: new Set(rowsView.rows.flatMap((row) => (row.crest ? [row.crest.name] : []))).size,
        arriving: grouping.analyzing || rowsView.step.done < rowsView.step.total,
      })
    : null;

  const finalePlanned = finale
    ? finalePlan(finale.rows, Math.min(finale.jerseys.length, FINALE_CARDS), fTiming)
    : null;
  useAt(finale && finalePlanned ? finale.tapAt + finalePlanned.letGoEnds : null, () =>
    setRowsGone(true),
  );
  const fView = finale
    ? finaleView({
        jerseys: finale.jerseys,
        outcome,
        unfinished: unfinishedJerseys(state, finale.sent),
        loose: looseUris.length,
      })
    : null;

  const beginFinale = () => {
    if (!rowsView || !state || finale || !rowsView.hang.enabled) {
      return;
    }
    const keys = rowsView.hang.draftIds;
    hang.hangUp(keys);
    const rows = rowsView.rows.length + (rowsView.loose ? 1 : 0) + (rowsView.failed ? 1 : 0);
    setFinale({
      tapAt: Date.now(),
      jerseys: finaleJerseys(state, keys),
      sent: new Set(keys),
      rows,
      starts: null,
    });
    // Where each front photo stands now, so the cards start there.
    void measureStarts(areaRef.current, photoRefs.current, keys).then((starts) =>
      setFinale((current) => (current ? { ...current, starts } : current)),
    );
  };

  return (
    <Screen testID="capture-stage">
      <StageHeader
        step={
          fView?.step ?? rowsView?.step ?? stageFlowStep({ beat: stage.beat, total, count, placed })
        }
        working={back === "leave"}
        leaveLabel={copy.capture.stage.leaveWithNotice}
        title={fView?.title ?? rowsView?.title ?? text.title}
        line={rowsView ? undefined : line}
        counter={fView?.counter ?? rowsCounterText ?? text.counter}
        progressLabel={
          fView
            ? copy.capture.finale.progressLabel
            : stage.beat === "picked" || stage.beat === "prepare"
              ? copy.capture.prepare.progressLabel
              : copy.capture.sorting.progressLabel
        }
        onBack={sessionId ? tapBack : undefined}
        backTestID="stage-back"
        testID="stage-header"
        lineTestID="stage-line"
        counterTestID="stage-counter"
      />
      <View
        ref={areaRef}
        style={{ flex: 1, marginTop: theme.space.lg }}
        onLayout={(event) => {
          const measured = event.nativeEvent.layout;
          setArea((current) => current ?? measured);
        }}
      >
        {rowsView && !rowsGone ? (
          <StageRows
            view={rowsView}
            origins={origins}
            startAt={rowPlan.startAt}
            timing={timing}
            {...rowActions}
            onRetryUpload={() => void grouping.retryUpload()}
            letGo={
              finale && finalePlanned
                ? { at: finalePlanned.letGoAt, duration: fTiming.letGo, hidden: finale.sent }
                : null
            }
            photoRef={(key, node) => {
              if (node) {
                photoRefs.current.set(key, node);
              } else {
                photoRefs.current.delete(key);
              }
            }}
          />
        ) : null}
        {finale && finalePlanned && fView && area ? (
          <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
            <StageFinale
              jerseys={finale.jerseys}
              starts={finale.starts}
              width={area.width}
              view={fView}
              saved={outcome ? new Set(outcome.saved) : null}
              tapAt={finale.tapAt}
              plan={finalePlanned}
              timing={fTiming}
              retrying={hang.hanging}
              onSee={leave}
              onRest={() => {
                const target = fView.buttons?.rest?.target;
                if (target) {
                  rowActions.onAction(target.key, target.action);
                }
              }}
              onRetry={() => hang.retry()}
              onLoose={rowActions.onLoose}
            />
          </View>
        ) : null}
        {rowsView ? null : (
          <StageScene
            beat={stage.beat}
            thumbs={thumbs}
            picked={picked}
            breathing={stage.beat === "prepare" || stage.beat === "finding"}
            ticks={stage.beat === "prepare" || stage.beat === "finding" ? count : 0}
            stacks={stacks}
            flights={plan.flights}
            timing={timing}
          />
        )}
      </View>
      {rowsView && !finale ? (
        <StageRowsDock
          label={rowsView.hang.label}
          enabled={rowsView.hang.enabled}
          hanging={hang.hanging}
          appearAt={rowPlan.endsAt}
          timing={timing}
          onHang={beginFinale}
          backgroundLabel={
            back === "leave"
              ? copy.capture.stage.leaveWithNotice
              : copy.capture.stage.continueInBackground
          }
          onBackground={tapBack}
        />
      ) : null}
      <StageSheetSlot up={sheetUp}>
        <SortingConditionPanel
          analyzing={grouping.analyzing}
          condition={state?.sortingCondition ?? null}
          onCondition={answerCondition}
          onClose={() => setSheet("closed")}
          sizeStep={{
            shown: sheet === "size",
            size: state?.sharedSize ?? null,
            onSize: answerSize,
            onNext: () => setSheet((current) => nextSheet(current, "done")),
          }}
          onSortByHand={sortByHand}
          sortByHandGone={!grouping.analyzing || !sessionId}
        />
      </StageSheetSlot>
      <StageSidePicker {...sidePicker} hint={sidePickerHint} />
      <StageLeaveSheet
        visible={asking}
        push={push}
        turnOn={turnOn}
        onLeave={() => {
          setAsking(false);
          leave();
        }}
        onStay={() => setAsking(false)}
      />
    </Screen>
  );
}

/**
 * The sheet rises from below the screen over the stage, so the pile never moves for it, and
 * leaves the same way, a little faster.
 */
function StageSheetSlot({ up, children }: { up: boolean; children: React.ReactNode }) {
  const theme = useKitTheme();
  const windowHeight = useWindowDimensions().height;
  const [mounted, setMounted] = useState(up);
  const [height, setHeight] = useState(0);
  const offset = useSharedValue(1);
  const enter = theme.motion.duration.base;

  useEffect(() => {
    if (up) {
      setMounted(true);
    }
  }, [up]);

  useEffect(() => {
    if (!mounted || height === 0) {
      return;
    }
    const easing = Easing.bezier(...theme.motion.easing.out);
    if (theme.motion.reduced) {
      offset.set(up ? 0 : 1);
      if (!up) {
        setMounted(false);
      }
      return;
    }
    offset.set(
      withTiming(
        up ? 0 : 1,
        { duration: up ? enter : Math.round(enter * 0.8), easing },
        (finished) => {
          if (finished && !up) {
            scheduleOnRN(setMounted, false);
          }
        },
      ),
    );
  }, [enter, height, mounted, offset, theme.motion.easing.out, theme.motion.reduced, up]);

  const slide = useAnimatedStyle(() => ({
    // 110 % of its own height, so its shadow is gone too when it is down.
    transform: [{ translateY: offset.get() * height * 1.1 }],
    // Unmeasured, it would show where it rests for one frame.
    opacity: height === 0 ? 0 : 1,
  }));

  if (!mounted) {
    return null;
  }
  return (
    <Animated.View
      style={[{ position: "absolute", left: 0, right: 0, bottom: 0 }, slide]}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {/* At large text the questions grow: the sheet stops at about half the screen and scrolls. */}
      <ScrollView style={{ maxHeight: windowHeight * SHEET_MAX_SHARE }} bounces={false}>
        {children}
      </ScrollView>
    </Animated.View>
  );
}

function noop() {}

/** Each key's front photo, centred, in `area`'s frame; a photo that cannot be measured is left out. */
async function measureStarts(
  area: ViewNode | null,
  photos: ReadonlyMap<string, ViewNode>,
  keys: readonly string[],
): Promise<Record<string, CardStart>> {
  // Left, top, width and height in the window: a tuple, as `measureInWindow` gives them.
  const measure = (node: ViewNode) =>
    new Promise<[number, number, number, number]>((resolve) => {
      node.measureInWindow((...box) => resolve(box));
    });
  if (!area) {
    return {};
  }
  const [areaLeft, areaTop] = await measure(area);
  const entries = await Promise.all(
    keys.map(async (key) => {
      const node = photos.get(key);
      if (!node) {
        return null;
      }
      const [left, top, width, tall] = await measure(node);
      if (width === 0) {
        return null;
      }
      const start: CardStart = {
        x: left - areaLeft + width / 2,
        y: top - areaTop + tall / 2,
        width,
      };
      return [key, start] as const;
    }),
  );
  return Object.fromEntries(entries.filter((entry) => entry !== null));
}
