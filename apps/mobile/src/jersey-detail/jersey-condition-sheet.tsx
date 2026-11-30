import type { JerseyCondition } from "@kit/domain";
import { useEffect, useState } from "react";
import { copy } from "@/locales";
import { Sheet } from "@/ui";
import { JerseyConditionScale } from "./jersey-condition-scale";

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
      title={copy.jerseyDetail.condition.title}
      dismissLabel={copy.jerseyDetail.condition.dismissSheet}
      onDismiss={() => finish(chosen)}
      onModalHide={onModalHide}
      testID="jersey-detail-sheet-condition"
    >
      <JerseyConditionScale
        testID="condition-scale"
        value={chosen}
        onChange={setChosen}
        onRelease={finish}
        lowEnd={copy.jerseyDetail.condition.lowEnd}
        highEnd={copy.jerseyDetail.condition.highEnd}
      />
    </Sheet>
  );
}
