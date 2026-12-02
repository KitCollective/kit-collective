import {
  type AdminReportRow,
  adminReportListSchema,
  adminReportRowSchema,
  REPORT_STATUSES,
  type ReportOutcome,
  type ReportStatus,
} from "@kit/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { ConfirmSheet } from "../components/ConfirmSheet.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { lastPage, pageParams, TablePagination } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

const COLUMNS = 6;

function formatStatus(status: ReportStatus): string {
  switch (status) {
    case "open":
      return "Open";
    case "actioned":
      return "Actioned";
    case "dismissed":
      return "Dismissed";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** A Collector in a report: their handle, or "Deleted collector" once their account is gone. */
export function reportPartyName(party: AdminReportRow["reporter"]): string {
  return party.handle ? `@${party.handle}` : "Deleted collector";
}

/** Reports Collectors filed, one status at a time; open ones can be closed with a note. */
export function ReportsTable() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { params: address, page, change } = useListAddress();
  const status = oneOf(REPORT_STATUSES, address.get("report_status")) ?? "open";
  const [revision, setRevision] = useState(0);
  const [closing, setClosing] = useState<AdminReportRow | null>(null);
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const query = pageParams(page);
  query.set("status", status);
  const { data, error, loading } = useApiResource(
    `/admin/reports?${query}`,
    adminReportListSchema,
    { failure: "Failed to load reports", revision },
  );

  function startClose(row: AdminReportRow) {
    setClosing(row);
    setOutcome(null);
    setNote("");
    setCloseError(null);
  }

  async function confirmClose() {
    if (!token || !closing || !outcome) {
      return;
    }
    setSaving(true);
    setCloseError(null);
    try {
      const body = await apiFetch(`/admin/reports/${closing.id}/close`, {
        token,
        method: "POST",
        body: JSON.stringify({ outcome, note: note.trim() }),
      });
      adminReportRowSchema.parse(body);
      setClosing(null);
      // The closed row leaves this view; when it was the last on the page, show the page before.
      if (data && data.rows.length === 1 && page > 0) {
        change({ page: Math.min(page - 1, lastPage(data.total - 1)) });
      }
      setRevision((value) => value + 1);
    } catch (closeFailure) {
      setCloseError(
        closeFailure instanceof Error ? closeFailure.message : "Failed to close the report",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="toolbar audit-filters">
        <div className="field season-field">
          <label htmlFor="report-status">Status</label>
          <select
            id="report-status"
            value={status}
            onChange={(event) =>
              change({
                set: { report_status: event.target.value === "open" ? null : event.target.value },
              })
            }
          >
            {REPORT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {formatStatus(value)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Filed</th>
              <th scope="col">Reporter</th>
              <th scope="col">Reported</th>
              <th scope="col">Reason</th>
              <th scope="col">From</th>
              {status === "open" ? (
                <th scope="col" aria-label="Actions" />
              ) : (
                <th scope="col">Closed</th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Loading reports…</div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Could not be loaded.</div>
                </td>
              </tr>
            ) : !data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">
                    <h2>{`No ${formatStatus(status).toLowerCase()} reports`}</h2>
                    <p>Reports Collectors file in the app appear here, newest first.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => (
                <tr key={row.id} className="report-row">
                  <td className="data-table-meta">{formatAuthDateTime(row.createdAt)}</td>
                  <td>{reportPartyName(row.reporter)}</td>
                  <td>
                    {row.reported.handle ? (
                      <button
                        type="button"
                        className="btn btn-tertiary"
                        aria-label={`Open ${reportPartyName(row.reported)}`}
                        onClick={() => navigate(`/collectors/${row.reported.id}`)}
                      >
                        {reportPartyName(row.reported)}
                      </button>
                    ) : (
                      reportPartyName(row.reported)
                    )}
                  </td>
                  <td className="data-table-primary">{row.reason ?? "—"}</td>
                  <td>{row.conversationId ? "Conversation" : "Profile"}</td>
                  {row.status === "open" ? (
                    <td className="data-table-row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={`Close report from ${reportPartyName(row.reporter)}`}
                        onClick={() => startClose(row)}
                      >
                        Close
                      </button>
                    </td>
                  ) : (
                    <td>
                      <div>{row.closedBy?.email ?? "Deleted Staff"}</div>
                      <div className="data-table-meta">{row.note}</div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        label="reports"
        page={page}
        list={data}
        loading={loading}
        onPage={(next) => change({ page: next })}
      />

      <ConfirmSheet
        open={closing !== null}
        title="Close this report?"
        description="Choose what came of it and write a note. The note is kept in the audit log."
        confirmLabel="Close report"
        confirmTone="primary"
        onClose={() => {
          if (!saving) {
            setClosing(null);
          }
        }}
        onConfirm={confirmClose}
        confirming={saving}
        confirmDisabled={outcome === null || note.trim().length === 0}
      >
        {closeError ? <div className="banner-error">{closeError}</div> : null}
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
    </>
  );
}
