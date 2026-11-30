import type { JerseyCondition } from "@kit/domain";
import { useEffect, useState } from "react";
import { Sheet } from "@/ui";
import { CONDITION_HIGH_END, CONDITION_LOW_END, CONDITION_TITLE } from "./condition-copy";
import { JerseyConditionScale } from "./jersey-condition-scale";

const DISMISS_LABEL = "Luk stand";

type JerseyConditionSheetProps = {
  visible: boolean;
  condition: JerseyCondition;
  /** Called once, and only with a condition that differs from the saved one. */
  onSelect: (condition: JerseyCondition) => void;
  onDismiss: () => void;
  onModalHide: () => void;
};

/**
 * Stand: the 1–10 scale. A tap or a drag saves when the finger lifts and closes the sheet.
 * A screen reader steps through the values and saves when it closes the sheet.
 */
export function JerseyConditionSheet({
  visible,
  condition,
  onSelect,
  onDismiss,
  onModalHide,
}: JerseyConditionSheetProps) {
  const [chosen, setChosen] = useState(condition);

  useEffect(() => {
    if (visible) {
      setChosen(condition);
    }
  }, [visible, condition]);

  const finish = (next: JerseyCondition) => {
    if (next !== condition) {
      onSelect(next);
    }
    onDismiss();
  };

  return (
    <Sheet
      visible={visible}
      title={CONDITION_TITLE}
      dismissLabel={DISMISS_LABEL}
      onDismiss={() => finish(chosen)}
      onModalHide={onModalHide}
      testID="jersey-detail-sheet-condition"
    >
      <JerseyConditionScale
        testID="condition-scale"
        value={chosen}
        onChange={setChosen}
        onRelease={finish}
        lowEnd={CONDITION_LOW_END}
        highEnd={CONDITION_HIGH_END}
      />
    </Sheet>
  );
}
