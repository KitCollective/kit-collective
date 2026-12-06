export type SegmentedOption<T extends string> = { value: T; label: string; count?: number };

/**
 * The Admin 2.0 Segmented control (docs/design-system.md, Revision 2026-12-04; ticket 43): two to
 * four views of the same list, each with its count. Not for filters that combine.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="segmented-option"
          aria-pressed={option.value === value}
          onClick={() => {
            if (option.value !== value) {
              onChange(option.value);
            }
          }}
        >
          <span>{option.label}</span>
          {option.count === undefined ? null : (
            <span className="segmented-count">{option.count}</span>
          )}
        </button>
      ))}
    </fieldset>
  );
}
