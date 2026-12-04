import { Sheet } from "./Sheet.js";

type GrantCompSheetProps = {
  open: boolean;
  expires: string;
  minExpires: string;
  onExpiresChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
  saving?: boolean;
  error?: string | null;
};

/** Grant a Comp until a date, in the shared Sheet (ticket 42). */
export function GrantCompSheet({
  open,
  expires,
  minExpires,
  onExpiresChange,
  onClose,
  onSave,
  saving = false,
  error = null,
}: GrantCompSheetProps) {
  return (
    <Sheet
      open={open}
      title="Grant comp?"
      description="The collector gets KitCollective+ until the date you set. A paid plan is never replaced. It is kept in the audit log."
      confirmLabel="Grant comp"
      confirmTone="primary"
      confirming={saving}
      confirmDisabled={expires.length === 0}
      onClose={() => {
        if (!saving) {
          onClose();
        }
      }}
      onConfirm={onSave}
    >
      {error ? <div className="banner-error">{error}</div> : null}
      <div className="field">
        <label htmlFor="grant-comp-expires">Expires</label>
        <input
          id="grant-comp-expires"
          type="datetime-local"
          value={expires}
          min={minExpires}
          onChange={(event) => onExpiresChange(event.target.value)}
          required
          disabled={saving}
        />
      </div>
    </Sheet>
  );
}
