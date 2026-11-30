import { copy } from "@/locales";
import { ConditionScale, type ConditionScaleProps } from "@/ui";
import { conditionSpoken } from "./condition";

type JerseyConditionScaleProps = Pick<
  ConditionScaleProps,
  "value" | "onChange" | "onRelease" | "lowEnd" | "highEnd" | "testID"
>;

/** ConditionScale with the words of a jersey's Stand. */
export function JerseyConditionScale(props: JerseyConditionScaleProps) {
  return (
    <ConditionScale
      {...props}
      label={copy.jerseyDetail.condition.title}
      valueText={conditionSpoken(props.value)}
      hint={copy.jerseyDetail.condition.hint}
    />
  );
}
