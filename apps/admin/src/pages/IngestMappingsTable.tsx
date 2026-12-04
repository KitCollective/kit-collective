import {
  type AdminIngestMappingRow,
  type AdminIngestMappingSaveResult,
  adminIngestMappingListSchema,
  INGEST_MAPPING_KINDS,
  INGEST_MAPPING_VIEWS,
} from "@kit/api-contract";
import { useState } from "react";
import { useApiResource } from "../api/use-api-resource.js";
import { DataTable, type DataTableColumn } from "../components/DataTable.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { MapValueSheet } from "../components/MapValueSheet.js";
import { Segmented } from "../components/Segmented.js";
import { lastPage, PAGE_SIZE, pageParams } from "../components/TablePagination.js";
import { useToast } from "../components/Toast.js";

function columns(
  view: (typeof INGEST_MAPPING_VIEWS)[number],
  onMap: (row: AdminIngestMappingRow) => void,
): DataTableColumn<AdminIngestMappingRow>[] {
  return [
    {
      key: "value",
      header: "Value",
      identity: true,
      cell: (row) => (
        <div className="data-table-primary">
          <div>{row.name ?? row.key}</div>
          {row.fkaId ? <div className="data-table-meta">{`FKA ${row.fkaId}`}</div> : null}
        </div>
      ),
    },
    { key: "kind", header: "Kind", cell: (row) => formatMappingKind(row.kind) },
    {
      key: "pages",
      header: "Pages",
      numeric: true,
      cell: (row) => <span className="data-table-mono">{row.pages}</span>,
    },
    {
      key: "issues",
      header: "Waiting issues",
      numeric: true,
      cell: (row) => <span className="data-table-mono">{row.openIssues}</span>,
    },
    {
      key: "means",
      header: "Means",
      cell: (row) => (row.dropped ? "Dropped" : (row.mapsTo?.name ?? "—")),
    },
    {
      key: "action",
      header: "",
      cell: (row) => (
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={`Map ${row.name ?? row.key}`}
          onClick={(event) => {
            event.stopPropagation();
            onMap(row);
          }}
        >
          {view === "unmapped" ? "Map" : "Change"}
        </button>
      ),
    },
  ];
}

function formatMappingView(view: (typeof INGEST_MAPPING_VIEWS)[number]): string {
  switch (view) {
    case "unmapped":
      return "Unmapped";
    case "mapped":
      return "Mapped";
    case "dropped":
      return "Dropped";
    default: {
      const exhaustive: never = view;
      return exhaustive;
    }
  }
}

function formatMappingKind(kind: (typeof INGEST_MAPPING_KINDS)[number]): string {
  return kind === "competition" ? "Competition" : "Manufacturer";
}

function savedSentence({ issuesResolved, pagesQueued }: AdminIngestMappingSaveResult): string {
  const issues = `${issuesResolved} ${issuesResolved === 1 ? "issue" : "issues"} resolved`;
  if (pagesQueued === 0) {
    return `${issues}, no pages to parse again.`;
  }
  return `${issues}, ${pagesQueued} ${pagesQueued === 1 ? "page" : "pages"} queued to parse again.`;
}

/** Source values and what they mean in master data, the most-carried first (ticket 39). */
export function IngestMappingsTable({ onSaved }: { onSaved?: () => void } = {}) {
  const { params: address, page, change } = useListAddress();
  const view = oneOf(INGEST_MAPPING_VIEWS, address.get("mapping")) ?? "unmapped";
  const kind = oneOf(INGEST_MAPPING_KINDS, address.get("kind"));
  const [revision, setRevision] = useState(0);
  const [mapping, setMapping] = useState<AdminIngestMappingRow | null>(null);
  const toast = useToast();

  const query = pageParams(page);
  query.set("view", view);
  if (kind) query.set("kind", kind);
  const { data, error, loading } = useApiResource(
    `/admin/ingest/mappings?${query}`,
    adminIngestMappingListSchema,
    { failure: "Failed to load the mappings", revision },
  );

  function saved(result: AdminIngestMappingSaveResult) {
    const name = mapping?.name ?? mapping?.key ?? "The value";
    setMapping(null);
    toast.show({
      message: `${name} saved. ${savedSentence(result)}`,
      audit: { action: "ingest_mapping.saved", targetType: "ingest_mapping" },
    });
    // A mapped value leaves Unmapped; when it was the last on the page, show the page before.
    if (view === "unmapped" && data && data.rows.length === 1 && page > 0) {
      change({ page: Math.min(page - 1, lastPage(data.total - 1)) });
    }
    setRevision((value) => value + 1);
    // A queued reparse changes the page's active jobs.
    onSaved?.();
  }

  return (
    <>
      <DataTable
        label="Mappings"
        noun="values"
        columns={columns(view, setMapping)}
        rows={data?.rows ?? null}
        rowKey={(row) => `${row.kind}:${row.key}`}
        rowLabel={(row) => row.name ?? row.key}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        sort={null}
        onSort={() => {}}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.total ?? 0}
        // The view's values of every kind: what the kind filter narrows.
        totalAll={(data?.facets.kind ?? []).reduce((sum, facet) => sum + facet.count, 0)}
        onPage={(next) => change({ page: next })}
        above={
          <Segmented
            label="Mapping views"
            value={view}
            options={INGEST_MAPPING_VIEWS.map((value) => ({
              value,
              label: formatMappingView(value),
              count: data?.views[value],
            }))}
            onChange={(next) => change({ set: { mapping: next === "unmapped" ? null : next } })}
          />
        }
        filters={[
          {
            key: "kind",
            label: "Kind",
            values: (data?.facets.kind ?? []).map((facet) => ({
              value: facet.value,
              label: formatMappingKind(facet.value),
              count: facet.count,
            })),
            selected: kind ? [kind] : [],
            // The API takes one kind: another replaces it.
            onChange: (next) =>
              change({ set: { kind: next.filter((value) => value !== kind)[0] ?? null } }),
          },
        ]}
        onClearFilters={() => change({ set: { kind: null } })}
        empty={{
          title: `No ${formatMappingView(view).toLowerCase()} values`,
          body:
            view === "unmapped"
              ? "Competitions and manufacturers the ingest could not map wait here."
              : "Values mapped or dropped appear here.",
        }}
      />

      <MapValueSheet value={mapping} onCancel={() => setMapping(null)} onSaved={saved} />
    </>
  );
}
