import {
  type AdminIngestJobRow,
  adminIngestBudgetSchema,
  adminIngestJobListSchema,
} from "@kit/api-contract";
import { INGEST_JOB_STATUSES } from "@kit/domain";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { DataTable, type DataTableColumn } from "../components/DataTable.js";
import { oneOf, onlyPicked, useListAddress } from "../components/list-address.js";
import { Segmented } from "../components/Segmented.js";
import { StartIngestJob } from "../components/StartIngestJob.js";
import { PAGE_SIZE, pageParams } from "../components/TablePagination.js";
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

const JOB_COLUMNS: DataTableColumn<AdminIngestJobRow>[] = [
  {
    key: "created",
    header: "Created",
    cell: (row) => <span className="data-table-meta">{formatAuthDateTime(row.createdAt)}</span>,
  },
  {
    key: "scope",
    header: "Scope",
    identity: true,
    cell: (row) => (
      <div className="data-table-primary">
        <div>{formatIngestScope(row.scope)}</div>
        <div className="data-table-meta">{row.mode}</div>
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => (
      <div>
        <div>{formatIngestJobStatus(row.status)}</div>
        {row.statusReason ? <div className="data-table-meta">{row.statusReason}</div> : null}
      </div>
    ),
  },
  { key: "pages", header: "Pages", cell: (row) => formatIngestItems(row) },
  {
    key: "credits",
    header: "Credits",
    cell: (row) => <span className="data-table-mono">{formatIngestCredits(row)}</span>,
  },
  { key: "requester", header: "Requested by", cell: (row) => formatIngestRequester(row) },
];

const INGEST_VIEWS = ["jobs", "issues", "coverage", "mappings"] as const;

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
      <section aria-label="Credit budget">
        {budget.error ? <div className="banner-error">{budget.error}</div> : null}
        {budget.data ? (
          <dl className="ingest-budget">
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

      <Segmented
        label="Ingest views"
        value={view}
        options={INGEST_VIEWS.map((value) => ({ value, label: VIEW_LABELS[value] }))}
        // A view keeps none of the other view's filters.
        onChange={(value) =>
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
      />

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

          <DataTable
            label="Ingest jobs"
            noun="jobs"
            columns={JOB_COLUMNS}
            rows={jobs.data?.rows ?? null}
            rowKey={(row) => row.id}
            rowLabel={(row) =>
              `${formatIngestScope(row.scope)}, ${formatIngestJobStatus(row.status)}`
            }
            onOpen={(row) => navigate(`/ingest/jobs/${row.id}`)}
            loading={jobs.loading}
            error={jobs.error}
            onRetry={() => setRevision((value) => value + 1)}
            sort={null}
            onSort={() => {}}
            page={page}
            pageSize={PAGE_SIZE}
            total={jobs.data?.total ?? 0}
            totalAll={jobs.data?.totalAll ?? 0}
            onPage={(next) => change({ page: next })}
            filters={[
              {
                key: "status",
                label: "Status",
                values: (jobs.data?.facets.status ?? []).map((facet) => ({
                  value: facet.value,
                  label: formatIngestJobStatus(facet.value),
                  count: facet.count,
                })),
                selected: status ? [status] : [],
                onChange: (next) => change({ set: { status: onlyPicked(status ?? null, next) } }),
              },
            ]}
            onClearFilters={() => change({ set: { status: null } })}
            empty={{
              title: "No ingest jobs",
              body: "Jobs started here or through the signed ingest API appear here, newest first.",
            }}
          />
        </>
      )}
    </div>
  );
}
