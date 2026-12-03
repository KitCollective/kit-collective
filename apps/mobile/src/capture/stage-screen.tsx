import type { JerseyCondition, JerseySize } from "@kit/domain";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useAuth } from "@/auth/AuthProvider";
import { firstUnsavedDraftId } from "@/capture/captureOverview";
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
import { identityReadWaits } from "@/capture/sortingPiles";
import { StageHeader } from "@/capture/stage-header";
import { StageScene, type StageStack } from "@/capture/stage-scene";
import {
  cycleBoundaryAfter,
  nextSheet,
  pickedFlights,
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
  STAGE_PACE,
  type StageEvent,
  tick,
} from "@/capture/stageChoreographer";
import { useConfirmGrouping } from "@/capture/use-confirm-grouping";
import { useConfirmVision } from "@/capture/use-confirm-vision";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { stickySize } from "@/prefs/stickySizeStore";
import { useVisionSwitch } from "@/prefs/vision-switch-device";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { Screen } from "@/ui";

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
};

/** Runs `run` at `at` (ms since epoch), once per `at`. */
function useAt(at: number | null, run: () => void) {
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    if (at === null) {
      return;
    }
    const timer = setTimeout(() => runRef.current(), Math.max(0, at - Date.now()));
    return () => clearTimeout(timer);
  }, [at]);
}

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
 * The add flow's one stage, beats 1–3 (design system, "Revision 2026-12-03 · Ét flow"): the picked
 * photos fly onto one pile, the pile breathes while they are made ready, a sheet asks condition
 * and size while Vision groups them, and they fly into one stack per jersey. The backend runs at
 * its own pace; the choreographer meters what reaches the screen, and each beat ends only when its
 * backend step is done, its moves have played and its loop is at a cycle boundary. At the end of
 * beat 3 the overview takes over (beats 4 and 5 are still the overview's).
 */
export function StageScreen({ thumbs: pickedThumbs, exported, sessionId }: StageScreenProps) {
  const router = useRouter();
  const theme = useKitTheme();
  const reduceMotion = useReduceMotion();
  const timing = useMemo(() => stageTiming(theme.motion), [theme.motion]);
  const [thumbs] = useState(() => [...pickedThumbs]);
  const total = thumbs.length;
  const picked = useMemo(() => pickedFlights(total, timing), [timing, total]);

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
    skipDraft: (draft) => identityReadWaits(draft, growing),
    queueKey: growing ?? "",
    onReadSaved: refresh,
  });

  // The session's files are what the stacks show: load them while the pile still breathes, so no
  // card flies out blank.
  const orderedUris = state?.orderedUris;
  useEffect(() => {
    if (orderedUris && orderedUris.length > 0) {
      void Image.prefetch([...orderedUris]).catch(() => undefined);
    }
  }, [orderedUris]);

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

  const [stage, setStage] = useState<{ beat: StageBeat; at: number }>(() => ({
    beat: "picked",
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
    sendPrepare(events);
  }, [grouping.failed, prepareStarted, prepared, readyCount, sendPrepare]);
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
    if (stage.beat === "finding" && (grouped || grouping.failed) && groupedAt === null) {
      setGroupedAt(Date.now());
    }
  }, [groupedAt, grouped, grouping.failed, stage.beat]);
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

  // Beat 3 once grouped: the stacks as they were when Vision answered; their names land later.
  const [stacked, setStacked] = useState<{
    keys: string[];
    counts: number[];
    loose: string[];
  } | null>(null);
  useAt(findingEnds, () => {
    if (grouping.failed || !state) {
      handOff();
      return;
    }
    const formed = state.drafts.filter((draft) => draft.photos.length > 0);
    setStacked({
      keys: formed.map((draft) => draft.id),
      counts: formed.map((draft) => draft.photos.length),
      loose: [...state.unboundUris],
    });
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
  useAt(stage.beat === "stacks" ? stage.at + plan.endsAt : null, () => {
    sendNames({ type: "done" });
  });
  const namesEnd = stage.beat === "stacks" && names.beat ? beatEndsAt(names.beat) : null;
  useAt(namesEnd, handOff);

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

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => subscription.remove();
  }, [leave]);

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

  const placed = stage.beat === "stacks" && now >= stage.at + plan.endsAt ? total : 0;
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
    stacks: stackCount,
    loose: stacked?.loose.length ?? 0,
  });
  const line =
    stage.beat === "prepare"
      ? copy.capture.prepare.caption
      : waitLineShown({ findingSince, now }) && stage.beat === "finding"
        ? copy.capture.stage.waitLine
        : undefined;
  const sheetUp = (stage.beat === "finding" || stage.beat === "stacks") && sheet !== "closed";

  return (
    <Screen testID="capture-stage">
      <StageHeader
        step={stageFlowStep({ beat: stage.beat, total, count, placed })}
        working={grouping.accepted}
        title={text.title}
        line={line}
        counter={text.counter}
        progressLabel={
          stage.beat === "picked" || stage.beat === "prepare"
            ? copy.capture.prepare.progressLabel
            : copy.capture.sorting.progressLabel
        }
        onBack={sessionId ? leave : undefined}
        backTestID="stage-back"
        testID="stage-header"
        lineTestID="stage-line"
        counterTestID="stage-counter"
      />
      <View style={{ flex: 1, marginTop: theme.space.lg }}>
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
      </View>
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
