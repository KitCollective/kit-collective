import {
  type AdminIngestIssueRow,
  adminIngestIssueListSchema,
  ingestIssueSeveritySchema,
  ingestIssueStageSchema,
} from "@kit/api-contract";
import { INGEST_ISSUE_SEVERITIES, INGEST_ISSUE_STAGES } from "@kit/domain";
import { useState } from "react";
import { useApiResource } from "../api/use-api-resource.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { ResolveIssueSheet } from "../components/ResolveIssueSheet.js";
import { lastPage, pageParams, TablePagination } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

const COLUMNS = 5;

/** The ingest issues: open ones to work through, or the resolved ones (ticket 37). */
export function IngestIssuesTable() {
  const { params: address, page, change } = useListAddress();
  const open = address.get("open") !== "false";
  const code = address.get("code");
  const severity = oneOf(INGEST_ISSUE_SEVERITIES, address.get("severity"));
  const stage = oneOf(INGEST_ISSUE_STAGES, address.get("stage"));
  const [revision, setRevision] = useState(0);
  const [resolving, setResolving] = useState<AdminIngestIssueRow | null>(null);

  const query = pageParams(page);
  query.set("open", open ? "true" : "false");
  if (code) query.set("code", code);
  if (severity) query.set("severity", severity);
  if (stage) query.set("stage", stage);
  const { data, error, loading } = useApiResource(
    `/admin/ingest/issues?${query}`,
    adminIngestIssueListSchema,
    { failure: "Failed to load the ingest issues", revision },
  );

  function resolved() {
    setResolving(null);
    // The resolved row leaves this view; when it was the last on the page, show the page before.
    if (data && data.rows.length === 1 && page > 0) {
      change({ page: Math.min(page - 1, lastPage(data.total - 1)) });
    }
    setRevision((value) => value + 1);
  }

  return (
    <>
      <div className="toolbar audit-filters">
        <div className="field season-field">
          <label htmlFor="issue-open">Show</label>
          <select
            id="issue-open"
            value={open ? "true" : "false"}
            onChange={(event) =>
              change({ set: { open: event.target.value === "true" ? null : "false" } })
            }
          >
            <option value="true">Open</option>
            <option value="false">Resolved</option>
          </select>
        </div>
        <div className="field season-field">
          <label htmlFor="issue-code">Reason</label>
          <select
            id="issue-code"
            value={code ?? ""}
            onChange={(event) => change({ set: { code: event.target.value || null } })}
          >
            <option value="">All reasons</option>
            {(data?.openByCode ?? []).map((row) => (
              <option key={row.code} value={row.code}>
                {`${row.reason} (${row.open})`}
              </option>
            ))}
            {code && !data?.openByCode.some((row) => row.code === code) ? (
              <option value={code}>{code}</option>
            ) : null}
          </select>
        </div>
        <div className="field season-field">
          <label htmlFor="issue-severity">Severity</label>
          <select
            id="issue-severity"
            value={severity ?? ""}
            onChange={(event) =>
              change({
                set: {
                  severity: ingestIssueSeveritySchema.safeParse(event.target.value).success
                    ? event.target.value
                    : null,
                },
              })
            }
          >
            <option value="">All</option>
            <option value="error">Errors</option>
            <option value="warning">Warnings</option>
          </select>
        </div>
        <div className="field season-field">
          <label htmlFor="issue-stage">Stage</label>
          <select
            id="issue-stage"
            value={stage ?? ""}
            onChange={(event) =>
              change({
                set: {
                  stage: ingestIssueStageSchema.safeParse(event.target.value).success
                    ? event.target.value
                    : null,
                },
              })
            }
          >
            <option value="">All stages</option>
            {INGEST_ISSUE_STAGES.map((value) => (
              <option key={value} value={value}>
                {value.replace("_", " ")}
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
              <th scope="col">{open ? "Last seen" : "Resolved"}</th>
              <th scope="col">Reason</th>
              <th scope="col">Page</th>
              <th scope="col">Stage</th>
              {open ? <th scope="col" aria-label="Actions" /> : <th scope="col">Resolution</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Loading ingest issues…</div>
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
                    <h2>{open ? "No open issues" : "No resolved issues"}</h2>
                    <p>Pages the ingest could not fetch, parse or map appear here.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => (
                <tr key={row.id}>
                  <td className="data-table-meta">
                    {formatAuthDateTime(open ? row.lastSeenAt : (row.resolvedAt ?? row.lastSeenAt))}
                  </td>
                  <td className="data-table-primary">
                    <div>{row.reason}</div>
                    <div className="data-table-meta">
                      {`${row.severity === "error" ? "Error" : "Warning"} · ${row.message}${
                        row.occurrences > 1 ? ` · seen ${row.occurrences} times` : ""
                      }`}
                    </div>
                  </td>
                  <td>{row.url ?? "—"}</td>
                  <td>{row.stage.replace("_", " ")}</td>
                  {open ? (
                    <td className="data-table-row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={`Resolve ${row.reason}`}
                        onClick={() => setResolving(row)}
                      >
                        Resolve
                      </button>
                    </td>
                  ) : (
                    <td>
                      <div>{row.resolvedBy ?? "—"}</div>
                      <div className="data-table-meta">{row.resolution}</div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        label="issues"
        page={page}
        list={data}
        loading={loading}
        onPage={(next) => change({ page: next })}
      />

      <ResolveIssueSheet
        issue={resolving}
        onCancel={() => setResolving(null)}
        onResolved={resolved}
      />
    </>
  );
}
