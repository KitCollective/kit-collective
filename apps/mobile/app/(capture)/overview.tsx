import { JERSEY_SIZES, type JerseySize } from "@kit/domain";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, ScrollView } from "react-native";
import { useAuth } from "@/auth/AuthProvider";
import { type BulkTile as BulkTileModel, bulkOverviewView } from "@/capture/bulkOverview";
import { useCaptureChooser } from "@/capture/capture-chooser";
import { captureScrollStyle } from "@/capture/capture-style";
import {
  emptyOverview,
  firstUnsavedDraftId,
  inboxRow,
  pendingUploadFailures,
  unsavedDraftCount,
  uploadFailureRow,
} from "@/capture/captureOverview";
import {
  addJerseyDraft,
  answerSortingCondition,
  applySharedCondition,
  applySharedSize,
  hasCatalogSide,
  markOverviewSession,
  setActiveDraft,
  switchSingleToBulkBind,
} from "@/capture/captureSession";
import { resolveVisionEnabled } from "@/capture/chooserVision";
import { visionMatcherRemainingToOutOfQuota } from "@/capture/confirmVisionQuota";
import { growingPileId } from "@/capture/groupingPrepare";
import { failedUploadView, hungUpView } from "@/capture/hangBatch";
import { HungUpScreen } from "@/capture/hung-up-screen";
import { identityRunKey, isIdentityReadNeeded } from "@/capture/identityDraftQueue";
import { visionRequestToken } from "@/capture/identitySuggestRequest";
import { leaveOverviewSession, unparkSessionById } from "@/capture/parkedSession";
import { PrepareScreen } from "@/capture/prepare-screen";
import { clearPrepareHandoff, prepareHandoffFor } from "@/capture/prepareHandoff";
import { prepareView } from "@/capture/preparePhotos";
import { SortingScreen } from "@/capture/sorting-screen";
import {
  identityReadWaits,
  sortingReadIds,
  sortingScreenShown,
  sortingView,
} from "@/capture/sortingPiles";
import { UploadFailedScreen } from "@/capture/upload-failed-screen";
import { useConfirmExit } from "@/capture/use-confirm-exit";
import { useConfirmGrouping } from "@/capture/use-confirm-grouping";
import { useConfirmVision } from "@/capture/use-confirm-vision";
import { useHangUp } from "@/capture/use-hang-up";
import { useLandingQueue } from "@/capture/use-landing-queue";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import { SessionSummaryRow } from "@/components/session-summary-row";
import { JerseyConditionScale } from "@/jersey-detail/jersey-condition-scale";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { stickySize } from "@/prefs/stickySizeStore";
import { useVisionSwitch } from "@/prefs/vision-switch-device";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import {
  ApplyToAllDock,
  AttentionBar,
  BulkGrid,
  BulkTile,
  Button,
  IconButton,
  Inline,
  Inset,
  Screen,
  SegmentedControl,
  Stack,
  Text,
} from "@/ui";

/**
 * The bulk overview (board Bulk 3): four or more photos with Vision on land here before Confirm.
 * It shows the piles forming, then every jersey as a tile. Size and condition are given to all at
 * once, and only the jerseys Vision could not settle ask for an answer.
 */
export default function CaptureOverviewScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const theme = useKitTheme();
  const reduceMotion = useReduceMotion();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { accessToken: sessionToken, entitlement, requestPremiumAccess } = useAuth();
  const visionRemembered = useVisionSwitch();
  const visionEnabled = resolveVisionEnabled(visionRemembered, entitlement?.visionMatcher);
  // Vision off means no grouping request leaves the device.
  const accessToken = visionRequestToken(sessionToken, visionEnabled);
  const { state, isSessionResolved, mutate, refresh } = usePersistedCaptureSession(sessionId);
  // Straight from "Gør fotos klar" in the picker: its progress and condition answer go on here.
  const [handoff] = useState(() => prepareHandoffFor(sessionId));
  const grouping = useConfirmGrouping({
    accessToken,
    sessionId,
    state,
    mutate,
    reduceMotion,
    preparedFrom: handoff?.progress ?? null,
  });
  const [sortedHere, setSortedHere] = useState(false);
  const [questionClosed, setQuestionClosed] = useState(handoff?.questionClosed ?? false);
  useEffect(() => {
    if (grouping.analyzing) {
      setSortedHere(true);
    }
  }, [grouping.analyzing]);
  const [focused, setFocused] = useState(true);
  const hang = useHangUp({ sessionId, accessToken: sessionToken, mutate });
  const { hanging, undoing, hangUp } = hang;
  const captureChooser = useCaptureChooser();

  // Each jersey is read as soon as its pile is placed, also while Vision is still sorting the
  // rest; only the pile that may still grow waits. Reading pauses while another screen of the
  // flow is on top, which reads its own.
  const visionOn =
    Boolean(accessToken) && !visionMatcherRemainingToOutOfQuota(entitlement?.visionMatcher);
  const growing = state ? growingPileId(state, { analyzing: grouping.analyzing }) : null;
  // Found jerseys land as rows one by one, never slower than Vision finds them.
  const pileIds = (state?.drafts ?? [])
    .filter((draft) => draft.photos.length > 0)
    .map((draft) => draft.id);
  const vision = useConfirmVision({
    accessToken: focused && visionOn ? accessToken : null,
    sessionId,
    draft: null,
    sessionDrafts: state?.drafts ?? [],
    mutate,
    jobId: null,
    setJobId: noop,
    setSelectedSeasonLabel: noop,
    onPremiumRequired: requestPremiumAccess,
    // A jersey with a club or national team already has the Collector's or Vision's answer.
    skipDraft: (draft) => identityReadWaits(draft, growing),
    queueKey: growing ?? "",
    onReadSaved: refresh,
  });
  const sortingReads = sortingReadIds(state?.drafts ?? [], {
    visionOn,
    settledKeys: vision.settledKeys,
    inFlightDraftIds: vision.inFlightDraftIds,
  });
  const landings = useLandingQueue(pileIds, {
    reduced: reduceMotion,
    sorting: grouping.analyzing || sortingReads.size > 0,
    reading: sortingReads,
  });

  // Back from Confirm, Tjek or Ret bunker: pick up what changed there.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      refresh();
      return () => setFocused(false);
    }, [refresh]),
  );

  // This session is the overview's from here on, and no longer parked while it is open.
  const claimedRef = useRef(false);
  useEffect(() => {
    if (!sessionId || !state || claimedRef.current) {
      return;
    }
    claimedRef.current = true;
    const answered = handoff?.condition ?? null;
    mutate((current) => {
      const claimed = markOverviewSession(current);
      return answered === null ? claimed : answerSortingCondition(claimed, answered);
    });
    clearPrepareHandoff(sessionId);
    unparkSessionById(sessionId);
  }, [handoff, mutate, sessionId, state]);

  // Every way out ends in the same exit: Luk, the parked tertiary button, Android back, and
  // any other removal of this screen. It parks the session, or clears it when nothing is left.
  const leaveSession = useCallback(() => {
    if (sessionId) {
      leaveOverviewSession(sessionId);
    }
  }, [sessionId]);
  const exitToCollection = useConfirmExit(sessionId, state, isSessionResolved, leaveSession);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        // An undo under way finishes first: it puts the jerseys back in this session.
        if (!undoing) {
          exitToCollection();
        }
        return true;
      });
      return () => subscription.remove();
    }, [exitToCollection, undoing]),
  );

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !undoing });
  }, [navigation, undoing]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("removed", () => leaveSession());
    // "removed" fires around this screen's unmount, so the listener outlives the cleanup by a tick.
    return () => queueMicrotask(unsubscribe);
  }, [leaveSession, navigation]);

  if (!sessionId || !state) {
    return <Screen>{null}</Screen>;
  }

  const analyzing = grouping.analyzing;
  const readingIds = new Set(
    state.drafts
      .filter(
        (draft) =>
          visionOn &&
          !hasCatalogSide(draft) &&
          isIdentityReadNeeded(draft) &&
          !vision.settledKeys.has(identityRunKey(draft)),
      )
      .map((draft) => draft.id),
  );
  const view = bulkOverviewView(state, { readingIds });
  const totalPhotos = state.orderedUris.length;
  const inbox = inboxRow(state);
  // The failed photos are still in the pile; the upload failure takes the inbox slot and the
  // inbox row follows it.
  const failedUris = pendingUploadFailures(grouping.uploadFailed, state);
  const uploadFailure = uploadFailureRow(failedUris.length, failedUris);
  const jerseyCount = view.tiles.length + (state.savedDrafts?.length ?? 0);
  const visionFailed = grouping.failed && jerseyCount === 0;
  const empty = emptyOverview({ failed: visionFailed, totalPhotos });

  const openConfirm = (draftId: string | null) => {
    mutate((current) => {
      let next = current;
      if (draftId && current.drafts.some((draft) => draft.id === draftId)) {
        next = setActiveDraft(next, draftId);
      } else if (!current.drafts.some((draft) => draft.id === current.activeDraftId)) {
        // Every jersey is saved: the loose photos still need a draft to land on.
        next = addJerseyDraft(switchSingleToBulkBind(next), { defaultSize: stickySize.get() });
      }
      return next;
    });
    router.push({ pathname: "/(capture)/confirm", params: { sessionId } });
  };

  const handlePrimary = () => {
    if (visionFailed) {
      grouping.retry();
      return;
    }
    exitToCollection();
  };

  const handleSortByHand = () => {
    grouping.stop();
    setQuestionClosed(true);
    openConfirm(firstUnsavedDraftId(state));
  };

  const openPiles = () => router.push({ pathname: "/(capture)/piles", params: { sessionId } });

  const openCheck = (draftId: string) =>
    router.push({ pathname: "/(capture)/check", params: { sessionId, draftId } });

  /** A tile opens where its question is answered; one without a question opens Confirm. */
  const openTile = ({ draftId, question }: Pick<BulkTileModel, "draftId" | "question">) => {
    if (question === "piles") {
      openPiles();
    } else if (question === "season") {
      openCheck(draftId);
    } else {
      openConfirm(draftId);
    }
  };

  if (grouping.prepare) {
    return (
      <PrepareScreen
        view={prepareView(grouping.prepare)}
        condition={state.sortingCondition ?? null}
        questionClosed={questionClosed}
        onCondition={(condition) => mutate((current) => answerSortingCondition(current, condition))}
        onCloseQuestion={() => setQuestionClosed(true)}
        onClose={exitToCollection}
      />
    );
  }

  const sorting = sortingScreenShown({
    analyzing,
    sortedHere,
    jerseyCount: view.tiles.length,
    questionClosed,
  });
  if (sorting) {
    return (
      <SortingScreen
        view={sortingView(state, {
          analyzing,
          reading: sortingReads,
          landed: landings.queue.landed,
          playing: landings.queue.playing?.draftId ?? null,
        })}
        landingMode={
          landings.queue.playing && landings.queue.playing.mode !== "instant"
            ? landings.queue.playing.mode
            : null
        }
        onLanded={landings.landed}
        analyzing={analyzing}
        accepted={grouping.accepted}
        condition={state.sortingCondition ?? null}
        questionClosed={questionClosed}
        onCondition={(condition) => mutate((current) => answerSortingCondition(current, condition))}
        onCloseQuestion={() => setQuestionClosed(true)}
        onSortByHand={handleSortByHand}
        onClose={exitToCollection}
      />
    );
  }

  if (hang.batch && hang.screen === "failed") {
    return (
      <UploadFailedScreen
        view={failedUploadView(hang.batch)}
        retrying={hanging}
        onRetryAll={() => hang.retry()}
        onRetryOne={hang.retry}
        onContinue={hang.continueOn}
        onClose={exitToCollection}
      />
    );
  }

  if (hang.batch && hang.screen === "hung") {
    const hungView = hungUpView(hang.batch, {
      total: hang.total,
      unfinished: unsavedDraftCount(state) > 0 || state.unboundUris.length > 0,
    });
    return (
      <HungUpScreen
        view={hungView}
        undoing={undoing}
        onSeeCollection={exitToCollection}
        onSecondary={() => {
          if (hungView.secondary.kind === "rest") {
            hang.done();
            return;
          }
          exitToCollection();
          captureChooser.open();
        }}
        onUndo={() => void hang.undo()}
      />
    );
  }

  const scroll = captureScrollStyle(theme);
  // With no tile left there is nothing to size or hang: say what happened and offer one way on.
  const hasTiles = view.tiles.length > 0;
  const title = hasTiles ? view.title : (view.hungLine ?? empty.title);

  return (
    <Screen testID="capture-overview" safeBottom={!hasTiles}>
      <Inset x="lg">
        <Inline justify="between" align="center">
          <IconButton
            variant="soft"
            icon="close"
            label={copy.capture.common.close}
            testID="overview-close"
            onPress={exitToCollection}
          />
          {hasTiles && !hanging ? (
            <Button
              size="compact"
              icon="swap-horizontal-outline"
              label={copy.capture.bulk.fixPiles}
              testID="overview-fix-piles"
              onPress={openPiles}
            />
          ) : null}
        </Inline>
      </Inset>
      <Inset x="lg" y="sm">
        <Stack gap="xs">
          <Text variant="screenTitle" accessibilityRole="header">
            {title}
          </Text>
          {view.askingLine && view.firstAsking ? (
            <AttentionBar
              message={view.askingLine}
              action={{
                label: copy.capture.bulk.checkNow,
                testID: "overview-check",
                disabled: hanging,
                onPress: () => view.firstAsking && openTile(view.firstAsking),
              }}
            />
          ) : null}
          {view.readingLine ? (
            <Text variant="caption" color="contentSecondary" testID="overview-reading">
              {view.readingLine}
            </Text>
          ) : null}
          {hasTiles && view.hungLine ? (
            <Text variant="caption" color="contentSecondary">
              {view.hungLine}
            </Text>
          ) : null}
          {!hasTiles && !view.hungLine ? (
            <Text variant="caption" color="contentSecondary">
              {empty.caption}
            </Text>
          ) : null}
        </Stack>
      </Inset>

      <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
        {uploadFailure || inbox ? (
          <Inset x="lg">
            <Stack gap="sm">
              {uploadFailure ? (
                <SessionSummaryRow
                  testID="overview-upload-failed"
                  thumbUris={uploadFailure.thumbUris}
                  title={uploadFailure.title}
                  caption={uploadFailure.caption}
                  pillLabel={uploadFailure.pill}
                  onPress={() => void grouping.retryUpload()}
                />
              ) : null}
              {inbox ? (
                <SessionSummaryRow
                  testID="overview-inbox"
                  thumbUris={inbox.thumbUris}
                  title={inbox.label}
                  pillLabel={inbox.pill}
                  onPress={() =>
                    router.push({ pathname: "/(capture)/unassigned", params: { sessionId } })
                  }
                />
              ) : null}
            </Stack>
          </Inset>
        ) : null}

        <BulkGrid>
          {view.tiles.map((tile, index) => (
            <BulkTile
              key={tile.draftId}
              testID={`overview-tile-${index}`}
              photoUri={tile.photoUri}
              caption={tile.caption}
              crestName={tile.crestName}
              pill={tile.pill}
              reading={tile.reading}
              label={tile.accessibilityLabel}
              onPress={() => {
                if (!hanging) {
                  openTile(tile);
                }
              }}
            />
          ))}
        </BulkGrid>
      </ScrollView>

      {hasTiles ? (
        <ApplyToAllDock
          testID="overview-dock"
          title={view.dockTitle}
          hint={copy.capture.bulk.tapHint}
          summary={copy.capture.bulk.sharedSummary(
            view.size ? copy.labels.size[view.size] : null,
            view.condition,
          )}
          openLabel={copy.capture.bulk.sharedOpen}
          closeLabel={copy.capture.bulk.sharedClose}
          size={
            <SegmentedControl<JerseySize | "">
              kind="number"
              grow
              label={copy.capture.details.size}
              options={JERSEY_SIZES.map((value) => ({
                value,
                label: copy.labels.size[value],
                testID: `overview-size-${value}`,
              }))}
              value={view.size ?? ""}
              onChange={(value) => {
                if (value && !hanging) {
                  mutate((current) => applySharedSize(current, value));
                }
              }}
            />
          }
          conditionTitle={copy.jerseyDetail.condition.title}
          conditionHint={copy.jerseyDetail.condition.hint}
          condition={
            <JerseyConditionScale
              testID="overview-condition"
              value={view.condition}
              onChange={(value) => {
                if (!hanging) {
                  mutate((current) => applySharedCondition(current, value));
                }
              }}
            />
          }
          action={
            <Button
              label={view.hang.label}
              testID="overview-primary"
              loading={hanging}
              disabled={!view.hang.enabled}
              onPress={() => void hangUp()}
            />
          }
        />
      ) : (
        <Inset x="lg">
          <Stack gap="sm">
            <Button label={empty.primary} testID="overview-primary" onPress={handlePrimary} />
            {empty.tertiary ? (
              <Button
                variant="text"
                label={empty.tertiary}
                testID="overview-tertiary"
                onPress={() => openConfirm(null)}
              />
            ) : null}
          </Stack>
        </Inset>
      )}
    </Screen>
  );
}

function noop() {}
