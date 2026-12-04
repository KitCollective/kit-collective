/**
 * The reason of a Staff action, with quick reasons as one-tap chips above the text
 * (docs/design-system.md, Revision 2026-12-04; ticket 42). A chip fills the text; the text stays
 * editable.
 */
export function ReasonField({
  id,
  label,
  value,
  onChange,
  reasons = [],
  disabled = false,
  maxLength = 500,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  reasons?: readonly string[];
  disabled?: boolean;
  maxLength?: number;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {reasons.length > 0 ? (
        <fieldset className="quick-reasons">
          <legend className="sr-only">Quick reasons</legend>
          {reasons.map((reason) => (
            <button
              key={reason}
              type="button"
              className="chip"
              aria-pressed={value === reason}
              disabled={disabled}
              onClick={() => onChange(reason)}
            >
              {reason}
            </button>
          ))}
        </fieldset>
      ) : null}
      <textarea
        id={id}
        value={value}
        maxLength={maxLength}
        rows={3}
        required
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
