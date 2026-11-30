import { ConditionScale, type ConditionScaleProps } from "@/ui";
import { CONDITION_HINT, CONDITION_TITLE, conditionSpoken } from "./condition-copy";

type JerseyConditionScaleProps = Pick<
  ConditionScaleProps,
  "value" | "onChange" | "onRelease" | "lowEnd" | "highEnd" | "testID"
>;

/** ConditionScale with the words of a jersey's Stand. */
export function JerseyConditionScale(props: JerseyConditionScaleProps) {
  return (
    <ConditionScale
      {...props}
      label={CONDITION_TITLE}
      valueText={conditionSpoken(props.value)}
      hint={CONDITION_HINT}
    />
  );
}
