import {
  type AdminCollectorUser,
  type AdminSuspension,
  adminCollectorUserSchema,
} from "@kit/api-contract";
import { useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { formatAuthDateTime } from "../pages/auth-event-labels.js";
import { ConfirmSheet } from "./ConfirmSheet.js";

const SELF_HINT = "You cannot suspend your own account.";

/**
 * Whether a Collector is Suspended (ADR-0074), and Suspend or Lift behind a Sheet with a reason.
 * The answer is the Collector drill again, which the page shows.
 */
export function SuspendCollector({
  userId,
  suspended,
  onChanged,
}: {
  userId: string;
  suspended: AdminSuspension | null;
  onChanged: (collector: AdminCollectorUser) => void;
}) {
  const { token, user: currentUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSelf = currentUser?.id === userId;
  const lifting = suspended !== null;

  async function confirm() {
    if (!token) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = await apiFetch(`/admin/collectors/${userId}/${lifting ? "lift" : "suspend"}`, {
        token,
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      onChanged(adminCollectorUserSchema.parse(body));
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to change the suspension");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {suspended ? (
        <p className="type-body">
          {`Suspended by ${suspended.by.email ?? "Deleted Staff"}, ${formatAuthDateTime(suspended.at)}: ${suspended.reason}`}
        </p>
      ) : null}
      <div className="toolbar toolbar--actions">
        <button
          type="button"
          className={lifting ? "btn btn-secondary" : "btn btn-destructive"}
          disabled={!lifting && isSelf}
          title={!lifting && isSelf ? SELF_HINT : undefined}
          onClick={() => {
            setReason("");
            setError(null);
            setOpen(true);
          }}
        >
          {lifting ? "Lift suspension" : "Suspend"}
        </button>
        {!lifting && isSelf ? <p className="type-caption toolbar-hint">{SELF_HINT}</p> : null}
      </div>

      <ConfirmSheet
        open={open}
        title={lifting ? "Lift this suspension?" : "Suspend this collector?"}
        description={
          lifting
            ? "They can sign in again. The reason is kept in the audit log."
            : "They cannot sign in, and every Auth session ends now. Nothing is deleted, and it can be lifted. The reason is kept in the audit log."
        }
        confirmLabel={lifting ? "Lift suspension" : "Suspend"}
        confirmTone={lifting ? "primary" : undefined}
        confirming={saving}
        confirmDisabled={reason.trim().length === 0}
        onClose={() => {
          if (!saving) {
            setOpen(false);
          }
        }}
        onConfirm={() => void confirm()}
      >
        {error ? <div className="banner-error">{error}</div> : null}
        <div className="field">
          <label htmlFor="suspend-reason">Reason</label>
          <textarea
            id="suspend-reason"
            value={reason}
            maxLength={500}
            rows={3}
            required
            disabled={saving}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
      </ConfirmSheet>
    </>
  );
}
