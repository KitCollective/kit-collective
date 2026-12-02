import type { JerseyCondition } from "@kit/domain";
import { ScrollView } from "react-native";
import { captureScrollStyle } from "@/capture/capture-style";
import { SortingConditionPanel } from "@/capture/sorting-condition-panel";
import type { SortingView } from "@/capture/sortingPiles";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useSortingNotice } from "@/notify/use-sorting-notice";
import {
  Button,
  IconButton,
  Inline,
  Inset,
  PileRow,
  PileRowWaiting,
  ProgressBar,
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
          <Text variant="season" accessibilityRole="header" numberOfLines={2}>
            {view.title}
          </Text>
          <Stack gap="xs" testID="overview-progress">
            <ProgressBar
              done={view.placed}
              total={view.total}
              label={copy.capture.sorting.progressLabel}
            />
            <Inline justify="between" align="start" gap="sm" wrap>
              <Text variant="caption" color="contentSecondary" testID="sorting-found">
                {view.found ?? ""}
              </Text>
              <Text variant="caption" color="contentSecondary">
                {view.counter}
              </Text>
            </Inline>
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
              seasonPending={pile.seasonPending}
              crestName={pile.crestName}
              reading={pile.reading}
              photoUris={pile.photoUris}
            />
          ))}
          {view.waitingUri ? <PileRowWaiting photoUri={view.waitingUri} /> : null}
        </Inset>
      </ScrollView>
      {questionClosed ? null : (
        <SortingConditionPanel
          analyzing={analyzing}
          condition={condition}
          onCondition={onCondition}
          onClose={onCloseQuestion}
        />
      )}
    </Screen>
  );
}
