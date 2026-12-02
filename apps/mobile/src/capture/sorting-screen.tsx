import type { JerseyCondition } from "@kit/domain";
import { ScrollView } from "react-native";
import { captureScrollStyle } from "@/capture/capture-style";
import { type SortingView, sortingCloseLabel } from "@/capture/sortingPiles";
import { conditionSpoken } from "@/jersey-detail/condition";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useSortingNotice } from "@/notify/use-sorting-notice";
import {
  Button,
  ConditionScale,
  IconButton,
  Inline,
  Inset,
  PileRow,
  PileRowWaiting,
  ProgressBar,
  QuestionPanel,
  Screen,
  Stack,
  Text,
} from "@/ui";

type SortingScreenProps = {
  view: SortingView;
  analyzing: boolean;
  /** Vision has the photos, so the app can be closed. */
  accepted: boolean;
  condition: JerseyCondition | null;
  questionClosed: boolean;
  onCondition: (condition: JerseyCondition) => void;
  /** The question is answered with a finger, or left. */
  onCloseQuestion: () => void;
  onSortByHand: () => void;
  onClose: () => void;
};

/** Board Bulk 2 · Bunkerne dannes: the piles form, and one question fills the wait. */
export function SortingScreen({
  view,
  analyzing,
  accepted,
  condition,
  questionClosed,
  onCondition,
  onCloseQuestion,
  onSortByHand,
  onClose,
}: SortingScreenProps) {
  const theme = useKitTheme();
  const scroll = captureScrollStyle(theme);
  const closeLabel = sortingCloseLabel({ analyzing, condition });
  const { notice, turnOn } = useSortingNotice();

  return (
    <Screen testID="capture-sorting" safeBottom={questionClosed}>
      <Inset x="lg">
        <Inline justify="between" align="center">
          <IconButton
            variant="soft"
            icon="close"
            label={copy.capture.common.close}
            testID="overview-close"
            onPress={onClose}
          />
          {analyzing ? (
            <Button
              size="compact"
              icon="hand-left-outline"
              label={copy.capture.sorting.byHandShort}
              testID="overview-tertiary"
              onPress={onSortByHand}
            />
          ) : null}
        </Inline>
      </Inset>
      <Inset x="lg">
        <Stack gap="md">
          <Inline align="end" gap="md">
            <Stack fill>
              <Text variant="screenTitle" accessibilityRole="header">
                {view.title}
              </Text>
            </Stack>
            <Text variant="caption" color="contentSecondary">
              {view.counter}
            </Text>
          </Inline>
          <Stack testID="overview-progress">
            <ProgressBar
              done={view.placed}
              total={view.total}
              label={copy.capture.sorting.progressLabel}
            />
          </Stack>
          {analyzing && notice === "offer" ? (
            <Inline>
              <Button
                size="compact"
                icon="notifications-outline"
                label={copy.capture.sorting.askForNotice}
                testID="sorting-ask-notice"
                onPress={turnOn}
              />
            </Inline>
          ) : null}
          {analyzing && accepted && notice === "on" ? (
            <Text variant="caption" color="contentSecondary" testID="sorting-can-close">
              {copy.capture.sorting.canClose}
            </Text>
          ) : null}
        </Stack>
      </Inset>
      <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
        <Inset x="lg">
          {view.piles.map((pile, index) => (
            <PileRow
              key={pile.draftId}
              testID={`sorting-pile-${index}`}
              title={pile.title}
              meta={pile.meta}
              season={pile.season}
              crestName={pile.crestName}
              photoUris={pile.photoUris}
            />
          ))}
          {view.waitingUri ? <PileRowWaiting photoUri={view.waitingUri} /> : null}
        </Inset>
      </ScrollView>
      {questionClosed ? null : (
        <QuestionPanel
          testID="sorting-condition"
          question={copy.capture.sorting.conditionQuestion}
          close={
            closeLabel
              ? { label: closeLabel, onPress: onCloseQuestion, testID: "sorting-condition-close" }
              : undefined
          }
        >
          <ConditionScale
            surface="panel"
            value={condition}
            onChange={onCondition}
            // Lifting a finger after sorting has ended moves on; before that the answer stays.
            onRelease={analyzing ? undefined : onCloseQuestion}
            label={copy.jerseyDetail.condition.title}
            valueText={conditionSpoken(condition)}
            hint={copy.jerseyDetail.condition.hint}
            lowEnd={copy.jerseyDetail.condition.lowEnd}
            highEnd={copy.jerseyDetail.condition.highEnd}
          />
        </QuestionPanel>
      )}
    </Screen>
  );
}
