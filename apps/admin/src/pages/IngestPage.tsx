import { adminIngestBudgetSchema, adminIngestJobListSchema } from "@kit/api-contract";
import { INGEST_JOB_STATUSES } from "@kit/domain";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { StartIngestJob } from "../components/StartIngestJob.js";
import { pageParams, TablePagination } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import { IngestCoverageTable } from "./IngestCoverageTable.js";
import { IngestIssuesTable } from "./IngestIssuesTable.js";
import { IngestMappingsTable } from "./IngestMappingsTable.js";
import {
  formatIngestCredits,
  formatIngestItems,
  formatIngestJobStatus,
  formatIngestRequester,
  formatIngestScope,
} from "./ingest-labels.js";

const COLUMNS = 6;

const VIEW_LABELS = {
  jobs: "Jobs",
  issues: "Issues",
  coverage: "Coverage",
  mappings: "Mappings",
} as const;

/** The FKA ingest: the month's credits and the jobs, newest first (ticket 34). */
export function IngestPage() {
  const navigate = useNavigate();
  const { params: address, page, change } = useListAddress();
  const view = oneOf(["issues", "coverage", "mappings"] as const, address.get("view")) ?? "jobs";
  const status = oneOf(INGEST_JOB_STATUSES, address.get("status"));
  const [revision, setRevision] = useState(0);

  const query = pageParams(page);
  if (status) {
    query.set("status", status);
  }
  // The Issues view reads its own list.
  const jobs = useApiResource(
    view === "jobs" ? `/admin/ingest/jobs?${query}` : null,
    adminIngestJobListSchema,
    {
      failure: "Failed to load the ingest jobs",
      revision,
    },
  );
  const budget = useApiResource("/admin/ingest/budget", adminIngestBudgetSchema, {
    failure: "Failed to load the credit budget",
    revision,
  });

  return (
    <div className="list-page">
      <section className="summary-panel" aria-label="Credit budget">
        {budget.error ? <div className="banner-error">{budget.error}</div> : null}
        {budget.data ? (
          <dl className="stats-row">
            <div>
              <dt>Remaining this month</dt>
              <dd className="type-mono">
                {budget.data.creditsRemainingThisMonth === null
                  ? "No budget set"
                  : `${budget.data.creditsRemainingThisMonth} credits`}
              </dd>
            </div>
            <div>
              <dt>Used this month</dt>
              <dd className="type-mono">{`${budget.data.creditsUsedThisMonth} credits`}</dd>
            </div>
            <div>
              <dt>Monthly budget</dt>
              <dd className="type-mono">
                {budget.data.monthlyBudget === null ? "—" : `${budget.data.monthlyBudget} credits`}
              </dd>
            </div>
            <div>
              <dt>Active jobs</dt>
              <dd className="type-mono">{budget.data.activeJobs}</dd>
            </div>
          </dl>
        ) : budget.loading ? (
          <p className="type-body">Loading the credit budget…</p>
        ) : null}
      </section>

      <fieldset className="chip-group toolbar-chips">
        <legend className="chip-group-legend">Ingest views</legend>
        {(["jobs", "issues", "coverage", "mappings"] as const).map((value) => (
          <button
            key={value}
            type="button"
            className="chip"
            aria-pressed={view === value}
            // A view keeps none of the other view's filters.
            onClick={() =>
              change({
                set: {
                  view: value === "jobs" ? null : value,
                  status: null,
                  open: null,
                  code: null,
                  severity: null,
                  stage: null,
                  coverage: null,
                  kind: null,
                  country: null,
                  mapping: null,
                },
              })
            }
          >
            {VIEW_LABELS[value]}
          </button>
        ))}
      </fieldset>

      {view === "issues" ? (
        <IngestIssuesTable />
      ) : view === "mappings" ? (
        <IngestMappingsTable onSaved={() => setRevision((value) => value + 1)} />
      ) : view === "coverage" ? (
        <IngestCoverageTable
          onStarted={() => {
            // The new job shows at the top of Jobs.
            change({ set: { view: null, coverage: null, kind: null, country: null } });
            setRevision((value) => value + 1);
          }}
        />
      ) : (
        <>
          <div className="toolbar toolbar--actions">
            <StartIngestJob
              onStarted={() => {
                // The new job is the newest; show it at the top of the full list.
                change({ set: { status: null } });
                setRevision((value) => value + 1);
              }}
            />
          </div>

          <div className="toolbar audit-filters">
            <div className="field season-field">
              <label htmlFor="ingest-status">Status</label>
              <select
                id="ingest-status"
                value={status ?? ""}
                onChange={(event) => change({ set: { status: event.target.value || null } })}
              >
                <option value="">All jobs</option>
                {INGEST_JOB_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {formatIngestJobStatus(value)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {jobs.error ? <div className="banner-error">{jobs.error}</div> : null}

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Created</th>
                  <th scope="col">Scope</th>
                  <th scope="col">Status</th>
                  <th scope="col">Pages</th>
                  <th scope="col">Credits</th>
                  <th scope="col">Requested by</th>
                </tr>
              </thead>
              <tbody>
                {jobs.loading ? (
                  <tr>
                    <td colSpan={COLUMNS}>
                      <div className="empty-state data-table-empty">Loading ingest jobs…</div>
                    </td>
                  </tr>
                ) : jobs.error ? (
                  <tr>
                    <td colSpan={COLUMNS}>
                      <div className="empty-state data-table-empty">Could not be loaded.</div>
                    </td>
                  </tr>
                ) : !jobs.data || jobs.data.rows.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMNS}>
                      <div className="empty-state data-table-empty">
                        <h2>No ingest jobs</h2>
                        <p>
                          {status
                            ? "No job has this status."
                            : "Jobs started here or through the signed ingest API appear here, newest first."}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  jobs.data.rows.map((row) => (
                    <tr
                      key={row.id}
                      tabIndex={0}
                      aria-label={`Open job ${formatIngestScope(row.scope)}, ${formatIngestJobStatus(row.status)}`}
                      onClick={() => navigate(`/ingest/jobs/${row.id}`)}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && event.key === "Enter") {
                          navigate(`/ingest/jobs/${row.id}`);
                        }
                      }}
                    >
                      <td className="data-table-meta">{formatAuthDateTime(row.createdAt)}</td>
                      <td className="data-table-primary">
                        <div>{formatIngestScope(row.scope)}</div>
                        <div className="data-table-meta">{row.mode}</div>
                      </td>
                      <td>
                        <div>{formatIngestJobStatus(row.status)}</div>
                        {row.statusReason ? (
                          <div className="data-table-meta">{row.statusReason}</div>
                        ) : null}
                      </td>
                      <td>{formatIngestItems(row)}</td>
                      <td className="data-table-mono">{formatIngestCredits(row)}</td>
                      <td>{formatIngestRequester(row)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            label="jobs"
            page={page}
            list={jobs.data}
            loading={jobs.loading}
            onPage={(next) => change({ page: next })}
          />
        </>
      )}
    </div>
  );
}
