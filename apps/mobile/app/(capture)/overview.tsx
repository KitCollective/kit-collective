import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/auth/AuthProvider";
import {
  firstUnsavedDraftId,
  inboxRow,
  overviewCaption,
  overviewDock,
  overviewRows,
  overviewTitle,
  pendingUploadFailures,
  unsavedDraftCount,
  uploadFailureRow,
} from "@/capture/captureOverview";
import {
  addJerseyDraft,
  answerSortingCondition,
  markOverviewSession,
  setActiveDraft,
  switchSingleToBulkBind,
} from "@/capture/captureSession";
import { resolveVisionEnabled } from "@/capture/chooserVision";
import { visionRequestToken } from "@/capture/identitySuggestRequest";
import { leaveOverviewSession, unparkSessionById } from "@/capture/parkedSession";
import { SortingScreen } from "@/capture/sorting-screen";
import { sortingScreenShown, sortingView } from "@/capture/sortingPiles";
import { useConfirmExit } from "@/capture/use-confirm-exit";
import { useConfirmGrouping } from "@/capture/use-confirm-grouping";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import {
  CaptureOverviewHeader,
  HEADER_FALLBACK_HEIGHT,
} from "@/components/capture-overview-header";
import { CaptureOverviewRow } from "@/components/capture-overview-row";
import { SessionSummaryRow } from "@/components/session-summary-row";
import { BUTTON_DOCK_FADE_SCROLL_PADDING, Button, ButtonDock } from "@/components/ui";
import { stickySize } from "@/prefs/stickySizeStore";
import { useVisionSwitch } from "@/prefs/vision-switch-device";
import { space } from "@/theme/tokens";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { useTheme } from "@/theme/use-theme";

/** The fade dock's own scroll clearance covers one button; the second one adds its height and gap. */
const SECOND_DOCK_BUTTON = 44 + space.gapSm;

/**
 * The bulk overview (docs/design-system.md, Capture session, Revision 2026-10-09, items 3 and 4):
 * four or more photos with Vision on land here before Confirm. It fills up as grouping runs, then
 * lists the jerseys that need a check first and the saved ones last.
 */
export default function CaptureOverviewScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { accessToken: sessionToken, entitlement } = useAuth();
  const visionRemembered = useVisionSwitch();
  const visionEnabled = resolveVisionEnabled(visionRemembered, entitlement?.visionMatcher);
  // Vision off means no grouping request leaves the device.
  const accessToken = visionRequestToken(sessionToken, visionEnabled);
  const { state, isSessionResolved, mutate, refresh } = usePersistedCaptureSession(sessionId);
  const grouping = useConfirmGrouping({ accessToken, sessionId, state, mutate, reduceMotion });
  const [sortedHere, setSortedHere] = useState(false);
  const [questionClosed, setQuestionClosed] = useState(false);
  useEffect(() => {
    if (grouping.analyzing) {
      setSortedHere(true);
    }
  }, [grouping.analyzing]);
  const [headerHeight, setHeaderHeight] = useState(insets.top + HEADER_FALLBACK_HEIGHT);

  // Back from Confirm: pick up the jerseys saved there.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // This session is the overview's from here on, and no longer parked while it is open.
  const claimedRef = useRef(false);
  useEffect(() => {
    if (!sessionId || !state || claimedRef.current) {
      return;
    }
    claimedRef.current = true;
    mutate((current) => markOverviewSession(current));
    unparkSessionById(sessionId);
  }, [mutate, sessionId, state]);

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
        exitToCollection();
        return true;
      });
      return () => subscription.remove();
    }, [exitToCollection]),
  );

  useEffect(
    () => navigation.addListener("beforeRemove", () => leaveSession()),
    [leaveSession, navigation],
  );

  if (!sessionId || !state) {
    return <View style={[styles.container, { backgroundColor: theme.canvas }]} />;
  }

  const analyzing = grouping.analyzing;
  const rows = overviewRows(state);
  const unsavedCount = unsavedDraftCount(state);
  const totalPhotos = state.orderedUris.length;
  const inbox = inboxRow(state);
  // The failed photos are still in the pile; the upload failure takes the inbox slot and the
  // inbox row follows it.
  const failedUris = pendingUploadFailures(grouping.uploadFailed, state);
  const uploadFailure = uploadFailureRow(failedUris.length, failedUris);
  const visionFailed = grouping.failed && rows.length === 0;
  const dock = overviewDock({
    failed: visionFailed,
    unsavedCount,
  });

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
    if (unsavedCount === 0) {
      exitToCollection();
      return;
    }
    openConfirm(firstUnsavedDraftId(state));
  };

  const handleSortByHand = () => {
    grouping.stop();
    setQuestionClosed(true);
    openConfirm(firstUnsavedDraftId(state));
  };

  const handleTertiary = () => {
    if (visionFailed) {
      openConfirm(null);
      return;
    }
    exitToCollection();
  };

  const sorting = sortingScreenShown({
    analyzing,
    sortedHere,
    jerseyCount: rows.length,
    questionClosed,
  });
  if (sorting) {
    return (
      <SortingScreen
        view={sortingView(state, { analyzing })}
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

  const dockPadding =
    BUTTON_DOCK_FADE_SCROLL_PADDING +
    Math.max(insets.bottom, space.insetMd) +
    (dock.tertiary ? SECOND_DOCK_BUTTON : 0);

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + space.insetSm, paddingBottom: dockPadding },
        ]}
        keyboardShouldPersistTaps="handled"
      >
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

        {rows.map((row, index) => (
          <CaptureOverviewRow
            key={`${row.kind}-${row.draftId}`}
            row={row}
            testID={`overview-row-${index}`}
            onPress={() => openConfirm(row.draftId)}
          />
        ))}
      </ScrollView>

      <CaptureOverviewHeader
        title={overviewTitle({ totalPhotos, jerseyCount: rows.length })}
        caption={overviewCaption({
          failed: grouping.failed,
          totalPhotos,
          jerseyCount: rows.length,
        })}
        onClose={exitToCollection}
        onMeasure={setHeaderHeight}
      />

      <ButtonDock variant="fade">
        <Button
          label={dock.primary.label}
          testID="overview-primary"
          variant="primary"
          width="fill"
          disabled={dock.primary.disabled}
          onPress={handlePrimary}
        />
        {dock.tertiary ? (
          <Button
            label={dock.tertiary}
            testID="overview-tertiary"
            variant="tertiary"
            width="fill"
            onPress={handleTertiary}
          />
        ) : null}
      </ButtonDock>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: space.insetLg,
    gap: space.gapMd,
  },
});
