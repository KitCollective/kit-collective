import type { JerseyCondition } from "@kit/domain";
import { ScrollView } from "react-native";
import { captureScrollStyle } from "@/capture/capture-style";
import { type SortingView, sortingCloseLabel } from "@/capture/sortingPiles";
import {
  CONDITION_HIGH_END,
  CONDITION_HINT,
  CONDITION_LOW_END,
  CONDITION_TITLE,
  conditionSpoken,
} from "@/jersey-detail/condition-copy";
import { useKitTheme } from "@/kit-theme";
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

const SORT_BY_HAND = "Sortér selv i stedet";
const CONDITION_QUESTION = "Hvilken stand er de fleste i?";

type SortingScreenProps = {
  view: SortingView;
  analyzing: boolean;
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

  return (
    <Screen testID="capture-sorting" safeBottom={questionClosed}>
      <Inline>
        <IconButton icon="close" label="Luk" testID="overview-close" onPress={onClose} />
      </Inline>
      <Inset x="lg">
        <Stack gap="sm">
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
            <ProgressBar done={view.placed} total={view.total} label="Sorterer fotos" />
          </Stack>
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
      {analyzing ? (
        <Button
          variant="text"
          label={SORT_BY_HAND}
          testID="overview-tertiary"
          onPress={onSortByHand}
        />
      ) : null}
      {questionClosed ? null : (
        <QuestionPanel
          testID="sorting-condition"
          question={CONDITION_QUESTION}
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
            label={CONDITION_TITLE}
            valueText={conditionSpoken(condition)}
            hint={CONDITION_HINT}
            lowEnd={CONDITION_LOW_END}
            highEnd={CONDITION_HIGH_END}
          />
        </QuestionPanel>
      )}
    </Screen>
  );
}
