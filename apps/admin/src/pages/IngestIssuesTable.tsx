import { type AdminIngestIssueRow, adminIngestIssueListSchema } from "@kit/api-contract";
import { INGEST_ISSUE_SEVERITIES, INGEST_ISSUE_STAGES } from "@kit/domain";
import { useState } from "react";
import { useApiResource } from "../api/use-api-resource.js";
import { DataTable, type DataTableColumn } from "../components/DataTable.js";
import { oneOf, onlyPicked, useListAddress } from "../components/list-address.js";
import { ResolveIssueSheet } from "../components/ResolveIssueSheet.js";
import { Segmented } from "../components/Segmented.js";
import { lastPage, PAGE_SIZE, pageParams } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

const SEVERITY_LABELS: Record<(typeof INGEST_ISSUE_SEVERITIES)[number], string> = {
  error: "Error",
  warning: "Warning",
};

/** A stage in words: `fetch` is Fetch, `match_kit` is Match kit. */
function stageLabel(stage: string): string {
  const words = stage.replace("_", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

function columns(
  open: boolean,
  onResolve: (row: AdminIngestIssueRow) => void,
): DataTableColumn<AdminIngestIssueRow>[] {
  return [
    {
      key: "when",
      header: open ? "Last seen" : "Resolved",
      cell: (row) => (
        <span className="data-table-meta">
          {formatAuthDateTime(open ? row.lastSeenAt : (row.resolvedAt ?? row.lastSeenAt))}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      identity: true,
      cell: (row) => (
        <div className="data-table-primary">
          <div>{row.reason}</div>
          <div className="data-table-meta">
            {`${SEVERITY_LABELS[row.severity]}: ${row.message}${
              row.occurrences > 1 ? `, seen ${row.occurrences} times` : ""
            }`}
          </div>
        </div>
      ),
    },
    { key: "page", header: "Page", cell: (row) => row.url ?? "—" },
    { key: "stage", header: "Stage", cell: (row) => row.stage.replace("_", " ") },
    open
      ? {
          key: "action",
          header: "",
          cell: (row) => (
            <button
              type="button"
              className="btn btn-secondary"
              aria-label={`Resolve ${row.reason}`}
              onClick={(event) => {
                event.stopPropagation();
                onResolve(row);
              }}
            >
              Resolve
            </button>
          ),
        }
      : {
          key: "resolution",
          header: "Resolution",
          cell: (row) => (
            <div>
              <div>{row.resolvedBy ?? "—"}</div>
              <div className="data-table-meta">{row.resolution}</div>
            </div>
          ),
        },
  ];
}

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
      <DataTable
        label="Ingest issues"
        noun="issues"
        columns={columns(open, setResolving)}
        rows={data?.rows ?? null}
        rowKey={(row) => row.id}
        rowLabel={(row) => row.reason}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        sort={null}
        onSort={() => {}}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.total ?? 0}
        // The view's issues of every reason: what the filters narrow.
        totalAll={open ? (data?.views.open ?? 0) : (data?.views.resolved ?? 0)}
        onPage={(next) => change({ page: next })}
        above={
          <Segmented
            label="Issue views"
            value={open ? "open" : "resolved"}
            options={[
              { value: "open", label: "Open", count: data?.views.open },
              { value: "resolved", label: "Resolved", count: data?.views.resolved },
            ]}
            onChange={(next) => change({ set: { open: next === "open" ? null : "false" } })}
          />
        }
        filters={[
          {
            key: "code",
            label: "Reason",
            values: (data?.facets.code ?? []).map((facet) => ({
              value: facet.value,
              label: facet.label,
              count: facet.count,
            })),
            selected: code ? [code] : [],
            onChange: (next) => change({ set: { code: onlyPicked(code, next) } }),
          },
          {
            key: "severity",
            label: "Severity",
            values: (data?.facets.severity ?? []).map((facet) => ({
              value: facet.value,
              label: SEVERITY_LABELS[facet.value],
              count: facet.count,
            })),
            selected: severity ? [severity] : [],
            onChange: (next) => change({ set: { severity: onlyPicked(severity ?? null, next) } }),
          },
          {
            key: "stage",
            label: "Stage",
            values: (data?.facets.stage ?? []).map((facet) => ({
              value: facet.value,
              label: stageLabel(facet.value),
              count: facet.count,
            })),
            selected: stage ? [stage] : [],
            onChange: (next) => change({ set: { stage: onlyPicked(stage ?? null, next) } }),
          },
        ]}
        onClearFilters={() => change({ set: { code: null, severity: null, stage: null } })}
        empty={{
          title: open ? "No open issues" : "No resolved issues",
          body: "Pages the ingest could not fetch, parse or map appear here.",
        }}
      />

      <ResolveIssueSheet
        issue={resolving}
        onCancel={() => setResolving(null)}
        onResolved={resolved}
      />
    </>
  );
}
