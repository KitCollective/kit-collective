import { type AdminReportRow, adminReportListSchema, REPORT_STATUSES } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { useAdminChrome } from "../components/AdminShell.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { CloseReportSheet } from "../components/CloseReportSheet.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { lastPage, pageParams, TablePagination } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import { formatReportStatus, reportName, reportOrigin, reportPartyName } from "./report-labels.js";

const COLUMNS = 6;

/** Reports Collectors filed, one status at a time; open ones can be closed with a note. */
export function ReportsTable() {
  const navigate = useNavigate();
  const { reportsChanged } = useAdminChrome();
  const { token } = useAuth();
  const { params: address, page, change } = useListAddress();
  const status = oneOf(REPORT_STATUSES, address.get("report_status")) ?? "open";
  const [revision, setRevision] = useState(0);
  const [closing, setClosing] = useState<AdminReportRow | null>(null);

  const query = pageParams(page);
  query.set("status", status);
  const { data, error, loading } = useApiResource(
    `/admin/reports?${query}`,
    adminReportListSchema,
    { failure: "Failed to load reports", revision },
  );

  function closed() {
    setClosing(null);
    // The closed row leaves this view; when it was the last on the page, show the page before.
    if (data && data.rows.length === 1 && page > 0) {
      change({ page: Math.min(page - 1, lastPage(data.total - 1)) });
    }
    setRevision((value) => value + 1);
    reportsChanged();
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
                {formatReportStatus(value)}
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
                    <h2>{`No ${formatReportStatus(status).toLowerCase()} reports`}</h2>
                    <p>Reports Collectors file in the app appear here, newest first.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => (
                <tr
                  key={row.id}
                  className="report-row"
                  tabIndex={0}
                  aria-label={reportName(row)}
                  onClick={() => navigate(`/collectors/reports/${row.id}`)}
                  onKeyDown={(event) => {
                    if (event.target === event.currentTarget && event.key === "Enter") {
                      navigate(`/collectors/reports/${row.id}`);
                    }
                  }}
                >
                  <td className="data-table-meta">{formatAuthDateTime(row.createdAt)}</td>
                  <td>{reportPartyName(row.reporter)}</td>
                  <td>
                    {row.reported.handle ? (
                      <button
                        type="button"
                        className="btn btn-tertiary"
                        aria-label={`Open ${reportPartyName(row.reported)}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          navigate(`/collectors/${row.reported.id}`);
                        }}
                      >
                        {reportPartyName(row.reported)}
                      </button>
                    ) : (
                      reportPartyName(row.reported)
                    )}
                  </td>
                  <td className="data-table-primary">{row.reason ?? "—"}</td>
                  <td>
                    {row.userJersey?.row ? (
                      <button
                        type="button"
                        className="btn btn-tertiary"
                        aria-label={`Open jersey ${row.userJersey.row.clubLabel || "—"} ${row.userJersey.row.seasonLabel} ${row.userJersey.row.type}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          navigate(`/collectors/${row.reported.id}/jerseys/${row.userJersey?.id}`);
                        }}
                      >
                        {row.userJersey.row.photoPath && token ? (
                          <span className="thumb-slot">
                            <AuthenticatedImage path={row.userJersey.row.photoPath} token={token} />
                          </span>
                        ) : null}
                        {reportOrigin(row)}
                      </button>
                    ) : (
                      reportOrigin(row)
                    )}
                  </td>
                  {row.status === "open" ? (
                    <td className="data-table-row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={`Close report from ${reportPartyName(row.reporter)}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setClosing(row);
                        }}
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

      <CloseReportSheet report={closing} onCancel={() => setClosing(null)} onClosed={closed} />
    </>
  );
}
