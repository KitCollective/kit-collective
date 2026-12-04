import { type AdminReportRow, adminReportRowSchema, type ReportOutcome } from "@kit/api-contract";
import { useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { ConfirmSheet } from "./ConfirmSheet.js";

type CloseReportSheetProps = {
  /** The report to close; null keeps the Sheet shut. */
  report: AdminReportRow | null;
  onCancel: () => void;
  /** Called with the closed report once the API has stored it. */
  onClosed: (closed: AdminReportRow) => void;
};

/**
 * Closes one open report as actioned or dismissed with a note. A refused close keeps the Sheet
 * open with the answer and what Staff typed.
 */
export function CloseReportSheet({ report, onCancel, onClosed }: CloseReportSheetProps) {
  const { token } = useAuth();
  const [shownFor, setShownFor] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A Sheet opened for another report starts empty.
  if (report && report.id !== shownFor) {
    setShownFor(report.id);
    setOutcome(null);
    setNote("");
    setError(null);
  }

  async function confirm() {
    if (!token || !report || !outcome) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = await apiFetch(`/admin/reports/${report.id}/close`, {
        token,
        method: "POST",
        body: JSON.stringify({ outcome, note: note.trim() }),
      });
      setShownFor(null);
      onClosed(adminReportRowSchema.parse(body));
    } catch (closeFailure) {
      setError(closeFailure instanceof Error ? closeFailure.message : "Failed to close the report");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ConfirmSheet
      open={report !== null}
      title="Close this report?"
      description="Choose what came of it and write a note. The note is kept in the audit log."
      confirmLabel="Close report"
      confirmTone="primary"
      onClose={() => {
        if (!saving) {
          setShownFor(null);
          onCancel();
        }
      }}
      onConfirm={confirm}
      confirming={saving}
      confirmDisabled={outcome === null || note.trim().length === 0}
    >
      {error ? <div className="banner-error">{error}</div> : null}
      <fieldset className="field field-choices">
        <legend>Outcome</legend>
        <label>
          <input
            type="radio"
            name="report-outcome"
            value="actioned"
            checked={outcome === "actioned"}
            disabled={saving}
            onChange={() => setOutcome("actioned")}
          />
          Actioned
        </label>
        <label>
          <input
            type="radio"
            name="report-outcome"
            value="dismissed"
            checked={outcome === "dismissed"}
            disabled={saving}
            onChange={() => setOutcome("dismissed")}
          />
          Dismissed
        </label>
      </fieldset>
      <div className="field">
        <label htmlFor="report-close-note">Note</label>
        <textarea
          id="report-close-note"
          value={note}
          maxLength={500}
          rows={3}
          required
          disabled={saving}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
    </ConfirmSheet>
  );
}
