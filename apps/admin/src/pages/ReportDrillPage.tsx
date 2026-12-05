import { type AdminReportRow, adminReportDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAdminChrome } from "../components/AdminShell.js";
import { CloseReportSheet } from "../components/CloseReportSheet.js";
import { JerseyCell } from "../components/IdentityCells.js";
import { OpenMessages } from "../components/OpenMessages.js";
import { RecordPage } from "../components/RecordPage.js";
import { SuspendCollector } from "../components/SuspendCollector.js";
import { formatOpenFor } from "./ReportsTable.js";
import { formatReportStatus, reportName, reportPartyName } from "./report-labels.js";

/** An ISO date and time to the minute, as Admin writes dates (Admin 2.0 · 5, Cell types). */
function isoMinute(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

/** Where a report was filed from, in one word. */
function filedFrom(report: AdminReportRow): string {
  if (report.userJersey) {
    return "Jersey";
  }
  return report.conversationId ? "Conversation" : "Profile";
}

/**
 * One report on the record layout (ticket 45): the decisions in the header, reversible first; what
 * the reporter wrote and what it is about in the main column; the reported Collector, the report's
 * facts and earlier reports in the rail.
 */
export function ReportDrillPage() {
  const { reportId } = useParams();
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
  const openCollector = (id: string) => navigate(`/collectors/${id}`);

  return (
    <RecordPage
      back="/reports"
      noun="Report"
      title={report ? `Report about ${reportPartyName(report.reported)}` : null}
      state={
        report ? (
          <span
            className={
              report.status === "open" ? "status-pill status-pill--warning" : "status-pill"
            }
          >
            {formatReportStatus(report.status)}
          </span>
        ) : null
      }
      actions={
        report ? (
          <>
            {reported ? (
              <SuspendCollector
                inHeader
                userId={reported.id}
                suspended={reported.suspended}
                onChanged={() => setRevision((value) => value + 1)}
              />
            ) : null}
            {report.status === "open" ? (
              <button type="button" className="btn btn-primary" onClick={() => setClosing(report)}>
                Close report
              </button>
            ) : null}
          </>
        ) : null
      }
      details={
        data && report
          ? [
              {
                label: "Reported collector",
                value: reported ? (
                  <div className="report-reported">
                    <button
                      type="button"
                      className="btn btn-tertiary"
                      aria-label={`Open collector @${reported.handle}`}
                      onClick={() => openCollector(reported.id)}
                    >
                      {`@${reported.handle}`}
                    </button>
                    {place ? <p className="type-caption">{place}</p> : null}
                    {reported.aboutMe ? (
                      <p className="type-body-dense">{reported.aboutMe}</p>
                    ) : null}
                    {reported.suspended ? (
                      <>
                        <span className="status-pill status-pill--danger">Suspended</span>
                        <p className="type-caption">
                          {`Suspended by ${reported.suspended.by.email ?? "Deleted Staff"}, ${isoMinute(reported.suspended.at)}: ${reported.suspended.reason}`}
                        </p>
                      </>
                    ) : null}
                  </div>
                ) : (
                  "This collector deleted their account."
                ),
              },
              {
                label: "Filed",
                value: <span className="type-mono">{isoMinute(report.createdAt)}</span>,
              },
              {
                label: "Open for",
                value: (
                  <span className="type-mono">
                    {formatOpenFor(report.createdAt, report.closedAt)}
                  </span>
                ),
              },
              {
                label: "Reporter",
                value: report.reporter.handle ? (
                  <button
                    type="button"
                    className="btn btn-tertiary"
                    aria-label={`Open collector @${report.reporter.handle}`}
                    onClick={() => openCollector(report.reporter.id)}
                  >
                    {`@${report.reporter.handle}`}
                  </button>
                ) : (
                  reportPartyName(report.reporter)
                ),
              },
              { label: "Filed from", value: filedFrom(report) },
              ...(report.closedAt
                ? [
                    {
                      label: "Closed",
                      value: (
                        <span className="type-mono">
                          {`${isoMinute(report.closedAt)} by ${report.closedBy?.email ?? "Deleted Staff"}`}
                        </span>
                      ),
                    },
                    { label: "Note", value: report.note },
                  ]
                : []),
              {
                label: "Earlier reports",
                value:
                  data.earlierReports.rows.length === 0 ? (
                    "None"
                  ) : (
                    <>
                      <ol className="record-list">
                        {data.earlierReports.rows.map((row) => (
                          <li key={row.id}>
                            <button
                              type="button"
                              className="btn btn-tertiary"
                              aria-label={reportName(row)}
                              onClick={() => navigate(`/collectors/reports/${row.id}`)}
                            >
                              {`${row.createdAt.slice(0, 10)} · ${formatReportStatus(row.status)} · ${row.reason ?? "No reason"}`}
                            </button>
                          </li>
                        ))}
                      </ol>
                      {data.earlierReports.total > data.earlierReports.rows.length ? (
                        <p className="type-caption">
                          {`Showing ${data.earlierReports.rows.length} of ${data.earlierReports.total}.`}
                        </p>
                      ) : null}
                    </>
                  ),
              },
            ]
          : []
      }
      error={error}
      loading={loading}
    >
      {data && report ? (
        <>
          <section className="record-section" aria-label="Words">
            <h3 className="record-section-title">{`What ${reportPartyName(report.reporter)} wrote`}</h3>
            <p className="type-body-dense report-words">{report.reason ?? "No reason given."}</p>
          </section>

          {report.userJersey ? (
            <section className="record-section" aria-label="Reported jersey">
              <h3 className="record-section-title">Reported jersey</h3>
              {report.userJersey.row ? (
                <button
                  type="button"
                  className="record-row-button"
                  aria-label={`Open reported jersey ${report.userJersey.row.clubLabel || "—"} ${report.userJersey.row.seasonLabel} ${report.userJersey.row.type}`}
                  onClick={() =>
                    navigate(`/collectors/${report.reported.id}/jerseys/${report.userJersey?.id}`)
                  }
                >
                  <JerseyCell
                    clubLabel={report.userJersey.row.clubLabel}
                    seasonLabel={report.userJersey.row.seasonLabel}
                    type={report.userJersey.row.type}
                    photoPath={report.userJersey.row.photoPath}
                  />
                </button>
              ) : (
                <p className="type-body-dense">The jersey was removed.</p>
              )}
            </section>
          ) : null}

          {report.conversationId ? (
            <section className="record-section" aria-label="Messages">
              <h3 className="record-section-title">Reported conversation</h3>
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

          {reported ? (
            <section className="record-section" aria-label="Jerseys">
              <h3 className="record-section-title">Jerseys other collectors can see</h3>
              {data.jerseys.rows.length === 0 ? (
                <p className="type-body-dense">
                  Other collectors see no jerseys from this collector.
                </p>
              ) : (
                <ul className="record-list">
                  {data.jerseys.rows.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        className="record-row-button"
                        aria-label={`Open jersey ${row.clubLabel || "—"} ${row.seasonLabel}`}
                        onClick={() => navigate(`/collectors/${reported.id}/jerseys/${row.id}`)}
                      >
                        <JerseyCell
                          clubLabel={row.clubLabel}
                          seasonLabel={row.seasonLabel}
                          type={row.type}
                          photoPath={row.photoPath}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {data.jerseys.total > data.jerseys.rows.length ? (
                <p className="type-caption">
                  {`Showing ${data.jerseys.rows.length} of ${data.jerseys.total} jerseys.`}
                </p>
              ) : null}
            </section>
          ) : null}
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
    </RecordPage>
  );
}
