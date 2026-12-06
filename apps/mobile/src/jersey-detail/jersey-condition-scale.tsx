import { copy } from "@/locales";
import { ConditionScale, type ConditionScaleProps } from "@/ui";

type JerseyConditionScaleProps = Pick<
  ConditionScaleProps,
  "value" | "onChange" | "onRelease" | "testID"
>;

/** ConditionScale named as a jersey's Stand. */
export function JerseyConditionScale(props: JerseyConditionScaleProps) {
  return <ConditionScale {...props} label={copy.jerseyDetail.condition.title} />;
}
