import { JERSEY_SIZES, type JerseyCondition, type JerseySize } from "@kit/domain";
import { View } from "react-native";
import { sortingCloseLabel } from "@/capture/sortingPiles";
import { conditionSpoken } from "@/jersey-detail/condition";
import { copy } from "@/locales";
import { Button, ConditionScale, QuestionPanel, SegmentedControl } from "@/ui";

type SortingConditionPanelProps = {
  /** Vision is still at work, so an answer waits for it instead of moving on. */
  analyzing: boolean;
  condition: JerseyCondition | null;
  onCondition: (condition: JerseyCondition) => void;
  onClose: () => void;
  /**
   * The add flow's stage asks size after condition (design system, "Ét flow", beat 3). With it,
   * lifting a finger from the condition scale, "Spring over" and "Færdig" all go on to size.
   */
  sizeStep?: {
    shown: boolean;
    size: JerseySize | null;
    onSize: (size: JerseySize) => void;
    /** Condition is answered or skipped: ask size. */
    onNext: () => void;
  };
  /** "Sortér selv i stedet": stop waiting for Vision. */
  onSortByHand?: () => void;
  /**
   * Vision has answered: the button goes, but keeps its room so the sheet never jumps under a
   * finger.
   */
  sortByHandGone?: boolean;
};

/** "Hvilken stand er de fleste i?": the one question that fills the wait of a bulk add. */
export function SortingConditionPanel({
  analyzing,
  condition,
  onCondition,
  onClose,
  sizeStep,
  onSortByHand,
  sortByHandGone = false,
}: SortingConditionPanelProps) {
  const sortByHand = onSortByHand ? (
    <View
      style={{ opacity: sortByHandGone ? 0 : 1 }}
      pointerEvents={sortByHandGone ? "none" : "auto"}
      accessibilityElementsHidden={sortByHandGone}
      importantForAccessibility={sortByHandGone ? "no-hide-descendants" : "auto"}
    >
      <Button
        variant="text"
        label={copy.capture.sorting.byHand}
        testID="sorting-by-hand"
        onPress={onSortByHand}
      />
    </View>
  ) : null;

  if (sizeStep?.shown) {
    return (
      <QuestionPanel
        testID="sorting-size"
        question={copy.capture.stage.sizeQuestion}
        close={{ label: copy.capture.sorting.skip, onPress: onClose, testID: "sorting-size-close" }}
      >
        <SegmentedControl<JerseySize | "">
          kind="number"
          grow
          label={copy.capture.details.size}
          options={JERSEY_SIZES.map((value) => ({
            value,
            label: copy.labels.size[value],
            testID: `sorting-size-${value}`,
          }))}
          value={sizeStep.size ?? ""}
          onChange={(value) => {
            if (value) {
              sizeStep.onSize(value);
            }
          }}
        />
        {sortByHand}
      </QuestionPanel>
    );
  }

  const closeLabel = sizeStep
    ? condition === null
      ? copy.capture.sorting.skip
      : copy.capture.sorting.done
    : sortingCloseLabel({ analyzing, condition });
  const close = sizeStep ? sizeStep.onNext : onClose;

  return (
    <QuestionPanel
      testID="sorting-condition"
      question={copy.capture.sorting.conditionQuestion}
      close={
        closeLabel
          ? { label: closeLabel, onPress: close, testID: "sorting-condition-close" }
          : undefined
      }
    >
      <ConditionScale
        surface="panel"
        value={condition}
        onChange={onCondition}
        // Lifting a finger after sorting has ended moves on; before that the answer stays.
        onRelease={sizeStep ? sizeStep.onNext : analyzing ? undefined : onClose}
        label={copy.jerseyDetail.condition.title}
        valueText={conditionSpoken(condition)}
        hint={copy.jerseyDetail.condition.hint}
        lowEnd={copy.jerseyDetail.condition.lowEnd}
        highEnd={copy.jerseyDetail.condition.highEnd}
      />
      {sortByHand}
    </QuestionPanel>
  );
}
