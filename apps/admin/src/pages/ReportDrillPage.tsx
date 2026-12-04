import { type AdminReportRow, adminReportDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { useAdminChrome } from "../components/AdminShell.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { BackLink } from "../components/BackLink.js";
import { CloseReportSheet } from "../components/CloseReportSheet.js";
import { OpenMessages } from "../components/OpenMessages.js";
import { SuspendCollector } from "../components/SuspendCollector.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import { formatReportStatus, reportName, reportOrigin, reportPartyName } from "./report-labels.js";

/** One report with the reported Collector, their visible jerseys and earlier reports. */
export function ReportDrillPage() {
  const { reportId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const { reportsChanged } = useAdminChrome();
  const [revision, setRevision] = useState(0);
  const [closing, setClosing] = useState<AdminReportRow | null>(null);
  const { data, error, loading } = useApiResource(
    reportId ? `/admin/reports/${reportId}` : null,
    adminReportDrillSchema,
    { failure: "Failed to load the report", revision },
  );

  const report = data?.report ?? null;
  const reported = data?.reported ?? null;
  const place = [reported?.city, reported?.countryLabel].filter(Boolean).join(", ");

  function openReport(row: AdminReportRow) {
    navigate(`/collectors/reports/${row.id}`);
  }

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/collectors" />
        <h2>{report ? `Report about ${reportPartyName(report.reported)}` : "Report"}</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {loading ? <p className="type-body">Loading report…</p> : null}

      {data && report ? (
        <>
          <section className="summary-panel">
            <dl className="stats-row">
              <div>
                <dt>Status</dt>
                <dd className="type-mono">{formatReportStatus(report.status)}</dd>
              </div>
              <div>
                <dt>Filed</dt>
                <dd className="type-mono">{formatAuthDateTime(report.createdAt)}</dd>
              </div>
              <div>
                <dt>By</dt>
                <dd className="type-mono">{reportPartyName(report.reporter)}</dd>
              </div>
              <div>
                <dt>From</dt>
                <dd className="type-mono">
                  {report.userJersey?.row ? (
                    <button
                      type="button"
                      className="btn btn-tertiary"
                      aria-label={`Open reported jersey ${report.userJersey.row.clubLabel || "—"} ${report.userJersey.row.seasonLabel} ${report.userJersey.row.type}`}
                      onClick={() =>
                        navigate(
                          `/collectors/${report.reported.id}/jerseys/${report.userJersey?.id}`,
                        )
                      }
                    >
                      {reportOrigin(report)}
                    </button>
                  ) : (
                    reportOrigin(report)
                  )}
                </dd>
              </div>
            </dl>
            <p className="type-body report-reason">{report.reason ?? "No reason given."}</p>
            {report.conversationId ? (
              <section className="section-block section-block--compact" aria-label="Messages">
                <h3 className="section-title">Reported conversation</h3>
                <OpenMessages
                  conversationId={report.conversationId}
                  names={
                    new Map([
                      [report.reporter.id, reportPartyName(report.reporter)],
                      [report.reported.id, reportPartyName(report.reported)],
                    ])
                  }
                />
              </section>
            ) : null}
            {report.status === "open" ? (
              <div className="toolbar toolbar--actions">
                <button
                  type="button"
                  className="btn btn-primary btn-primary--auto"
                  onClick={() => setClosing(report)}
                >
                  Close report
                </button>
              </div>
            ) : (
              <p className="type-caption">
                {`Closed by ${report.closedBy?.email ?? "Deleted Staff"}${
                  report.closedAt ? `, ${formatAuthDateTime(report.closedAt)}` : ""
                }: ${report.note ?? ""}`}
              </p>
            )}
          </section>

          {reported ? (
            <>
              <section className="section-block section-block--compact">
                <h3 className="section-title">Reported collector</h3>
                <div className="report-person">
                  {reported.avatarPath && token ? (
                    <span className="avatar-slot">
                      <AuthenticatedImage path={reported.avatarPath} token={token} />
                    </span>
                  ) : (
                    <span className="avatar-slot" aria-hidden="true">
                      {reported.handle.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <button
                      type="button"
                      className="btn btn-tertiary"
                      aria-label={`Open collector @${reported.handle}`}
                      onClick={() => navigate(`/collectors/${reported.id}`)}
                    >
                      {`@${reported.handle}`}
                    </button>
                    {place ? <p className="type-caption">{place}</p> : null}
                    {reported.aboutMe ? <p className="type-body">{reported.aboutMe}</p> : null}
                  </div>
                </div>
                <SuspendCollector
                  userId={reported.id}
                  suspended={reported.suspended}
                  onChanged={() => setRevision((value) => value + 1)}
                />
              </section>

              <section className="section-block">
                <h3 className="section-title">Jerseys other collectors can see</h3>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th className="data-table-mark" scope="col">
                          Thumb
                        </th>
                        <th scope="col">Club</th>
                        <th scope="col">Season</th>
                        <th scope="col">Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.jerseys.rows.length === 0 ? (
                        <tr>
                          <td colSpan={4}>
                            <div className="empty-state data-table-empty">
                              <h2>No jerseys</h2>
                              <p>Other collectors see no jerseys from this collector.</p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        data.jerseys.rows.map((row) => {
                          const open = () =>
                            navigate(`/collectors/${reported.id}/jerseys/${row.id}`);
                          return (
                            <tr
                              key={row.id}
                              tabIndex={0}
                              aria-label={`Open jersey ${row.clubLabel || "—"} ${row.seasonLabel}`}
                              onClick={open}
                              onKeyDown={(event) => {
                                if (event.target === event.currentTarget && event.key === "Enter") {
                                  open();
                                }
                              }}
                            >
                              <td className="data-table-mark">
                                {row.photoPath && token ? (
                                  <span className="thumb-slot">
                                    <AuthenticatedImage path={row.photoPath} token={token} />
                                  </span>
                                ) : (
                                  <span className="thumb-slot" aria-hidden />
                                )}
                              </td>
                              <td className="data-table-primary">{row.clubLabel || "—"}</td>
                              <td className="data-table-mono">{row.seasonLabel}</td>
                              <td className="data-table-mono">{row.type}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {data.jerseys.total > data.jerseys.rows.length ? (
                  <p className="type-caption">
                    {`Showing ${data.jerseys.rows.length} of ${data.jerseys.total} jerseys.`}
                  </p>
                ) : null}
              </section>
            </>
          ) : (
            <section className="section-block section-block--compact">
              <h3 className="section-title">Reported collector</h3>
              <p className="type-body">This collector deleted their account.</p>
            </section>
          )}

          <section className="section-block">
            <h3 className="section-title">Earlier reports about this collector</h3>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Filed</th>
                    <th scope="col">Reporter</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.earlierReports.rows.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <div className="empty-state data-table-empty">
                          <h2>No earlier reports</h2>
                          <p>This is the first report about this collector.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    data.earlierReports.rows.map((row) => (
                      <tr
                        key={row.id}
                        tabIndex={0}
                        aria-label={reportName(row)}
                        onClick={() => openReport(row)}
                        onKeyDown={(event) => {
                          if (event.target === event.currentTarget && event.key === "Enter") {
                            openReport(row);
                          }
                        }}
                      >
                        <td className="data-table-meta">{formatAuthDateTime(row.createdAt)}</td>
                        <td>{reportPartyName(row.reporter)}</td>
                        <td className="data-table-primary">{row.reason ?? "—"}</td>
                        <td>{formatReportStatus(row.status)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {data.earlierReports.total > data.earlierReports.rows.length ? (
              <p className="type-caption">
                {`Showing ${data.earlierReports.rows.length} of ${data.earlierReports.total} reports.`}
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      <CloseReportSheet
        report={closing}
        onCancel={() => setClosing(null)}
        onClosed={() => {
          setClosing(null);
          setRevision((value) => value + 1);
          reportsChanged();
        }}
      />
    </div>
  );
}
