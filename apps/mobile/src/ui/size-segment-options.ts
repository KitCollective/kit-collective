import { JERSEY_SIZES, type JerseySize } from "@kit/domain";
import { copy } from "@/locales";

/** A cell of the size picker: a size, or `"all"` for **Alle** on a filter. */
export type SizeSegmentValue = JerseySize | "all";

export type SizeSegmentOption = {
  value: SizeSegmentValue;
  label: string;
  testID?: string;
};

/** XS to XXL, with **Alle** first when `allLabel` is given (a filter such as Ønsker). */
export function sizeSegmentOptions({
  allLabel,
  testIDPrefix,
}: {
  allLabel?: string;
  testIDPrefix?: string;
}): SizeSegmentOption[] {
  const sizes = JERSEY_SIZES.map(
    (size): SizeSegmentOption => ({ value: size, label: copy.labels.size[size] }),
  );
  const options: SizeSegmentOption[] =
    allLabel === undefined ? sizes : [{ value: "all", label: allLabel }, ...sizes];
  return testIDPrefix === undefined
    ? options
    : options.map((option) => ({ ...option, testID: `${testIDPrefix}-${option.value}` }));
}

/**
 * The selected cell for a size. No size selects **Alle** when the picker has it, and otherwise no
 * cell (`""` matches none).
 */
export function sizeSegmentValue(size: JerseySize | null, withAll: boolean): SizeSegmentValue | "" {
  if (size !== null) {
    return size;
  }
  return withAll ? "all" : "";
}

/** The size a cell stands for; **Alle** is no size. */
export function sizeFromSegment(value: SizeSegmentValue | ""): JerseySize | null {
  return value === "all" || value === "" ? null : value;
}
