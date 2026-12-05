import {
  type AdminCollectorUser,
  type AdminSuspension,
  adminCollectorUserSchema,
} from "@kit/api-contract";
import { useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { formatAuthDateTime } from "../pages/auth-event-labels.js";
import { QUICK_REASONS } from "./quick-reasons.js";
import { ReasonField } from "./ReasonField.js";
import { Sheet } from "./Sheet.js";
import { useToast } from "./Toast.js";

const SELF_HINT = "You cannot suspend your own account.";

/**
 * Whether a Collector is Suspended (ADR-0074), and Suspend or Lift behind a Sheet with a reason.
 * The answer is the Collector drill again, which the page shows. `button` shows only the button,
 * for a record page's header that names the suspension elsewhere (ticket 46).
 */
export function SuspendCollector({
  userId,
  suspended,
  onChanged,
  button = false,
}: {
  userId: string;
  suspended: AdminSuspension | null;
  onChanged: (collector: AdminCollectorUser) => void;
  button?: boolean;
}) {
  const { token, user: currentUser } = useAuth();
  const toast = useToast();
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
      toast.show({
        message: lifting ? "Suspension lifted." : "Collector suspended.",
        audit: {
          action: lifting ? "user.suspension_lifted" : "user.suspended",
          targetType: "user",
          targetId: userId,
        },
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to change the suspension");
    } finally {
      setSaving(false);
    }
  }

  const trigger = (
    <button
      type="button"
      // On a record page Suspend is the reversible action, so the plain one (Admin 2.0 · 2, 6).
      className={lifting || button ? "btn btn-secondary" : "btn btn-destructive"}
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
  );

  return (
    <>
      {suspended && !button ? (
        <p className="type-body">
          {`Suspended by ${suspended.by.email ?? "Deleted Staff"}, ${formatAuthDateTime(suspended.at)}: ${suspended.reason}`}
        </p>
      ) : null}
      {button ? (
        <>
          {trigger}
          {!lifting && isSelf ? <p className="type-caption toolbar-hint">{SELF_HINT}</p> : null}
        </>
      ) : (
        <div className="toolbar toolbar--actions">
          {trigger}
          {!lifting && isSelf ? <p className="type-caption toolbar-hint">{SELF_HINT}</p> : null}
        </div>
      )}

      <Sheet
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
        <ReasonField
          id="suspend-reason"
          label="Reason"
          value={reason}
          disabled={saving}
          reasons={lifting ? [] : QUICK_REASONS.suspend}
          onChange={setReason}
        />
      </Sheet>
    </>
  );
}
