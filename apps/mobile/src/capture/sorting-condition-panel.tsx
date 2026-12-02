import type { JerseyCondition } from "@kit/domain";
import { sortingCloseLabel } from "@/capture/sortingPiles";
import { conditionSpoken } from "@/jersey-detail/condition";
import { copy } from "@/locales";
import { ConditionScale, QuestionPanel } from "@/ui";

type SortingConditionPanelProps = {
  /** Vision is still at work, so an answer waits for it instead of moving on. */
  analyzing: boolean;
  condition: JerseyCondition | null;
  onCondition: (condition: JerseyCondition) => void;
  onClose: () => void;
};

/** "Hvilken stand er de fleste i?": the one question that fills the wait of a bulk add. */
export function SortingConditionPanel({
  analyzing,
  condition,
  onCondition,
  onClose,
}: SortingConditionPanelProps) {
  const closeLabel = sortingCloseLabel({ analyzing, condition });

  return (
    <QuestionPanel
      testID="sorting-condition"
      question={copy.capture.sorting.conditionQuestion}
      close={
        closeLabel
          ? { label: closeLabel, onPress: onClose, testID: "sorting-condition-close" }
          : undefined
      }
    >
      <ConditionScale
        surface="panel"
        value={condition}
        onChange={onCondition}
        // Lifting a finger after sorting has ended moves on; before that the answer stays.
        onRelease={analyzing ? undefined : onClose}
        label={copy.jerseyDetail.condition.title}
        valueText={conditionSpoken(condition)}
        hint={copy.jerseyDetail.condition.hint}
        lowEnd={copy.jerseyDetail.condition.lowEnd}
        highEnd={copy.jerseyDetail.condition.highEnd}
      />
    </QuestionPanel>
  );
}
