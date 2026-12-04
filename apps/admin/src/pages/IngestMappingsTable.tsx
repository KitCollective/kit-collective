import {
  type AdminIngestMappingRow,
  type AdminIngestMappingSaveResult,
  adminIngestMappingListSchema,
  INGEST_MAPPING_KINDS,
  INGEST_MAPPING_VIEWS,
} from "@kit/api-contract";
import { useState } from "react";
import { useApiResource } from "../api/use-api-resource.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { MapValueSheet } from "../components/MapValueSheet.js";
import { lastPage, pageParams, TablePagination } from "../components/TablePagination.js";

const COLUMNS = 6;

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
  const [notice, setNotice] = useState<string | null>(null);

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
    setNotice(`${name} saved. ${savedSentence(result)}`);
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
      <div className="toolbar audit-filters">
        <fieldset className="chip-group toolbar-chips">
          <legend className="chip-group-legend">Mapping views</legend>
          {INGEST_MAPPING_VIEWS.map((value) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={view === value}
              onClick={() => change({ set: { mapping: value === "unmapped" ? null : value } })}
            >
              {formatMappingView(value)}
            </button>
          ))}
        </fieldset>
        <div className="field season-field">
          <label htmlFor="mapping-kind">Kind</label>
          <select
            id="mapping-kind"
            value={kind ?? ""}
            onChange={(event) => change({ set: { kind: event.target.value || null } })}
          >
            <option value="">Competitions and manufacturers</option>
            {INGEST_MAPPING_KINDS.map((value) => (
              <option key={value} value={value}>
                {formatMappingKind(value)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {notice ? (
        <div className="banner-success" role="status">
          {notice}
        </div>
      ) : null}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Value</th>
              <th scope="col">Kind</th>
              <th scope="col">Pages</th>
              <th scope="col">Waiting issues</th>
              <th scope="col">Means</th>
              <th scope="col" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Loading mappings…</div>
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
                    <h2>{`No ${formatMappingView(view).toLowerCase()} values`}</h2>
                    <p>
                      {view === "unmapped"
                        ? "Competitions and manufacturers the ingest could not map wait here."
                        : "Values mapped or dropped appear here."}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => (
                <tr key={`${row.kind}:${row.key}`}>
                  <td className="data-table-primary">
                    <div>{row.name ?? row.key}</div>
                    {row.fkaId ? <div className="data-table-meta">{`FKA ${row.fkaId}`}</div> : null}
                  </td>
                  <td>{formatMappingKind(row.kind)}</td>
                  <td className="data-table-mono">{row.pages}</td>
                  <td className="data-table-mono">{row.openIssues}</td>
                  <td>{row.dropped ? "Dropped" : (row.mapsTo?.name ?? "—")}</td>
                  <td className="data-table-row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      aria-label={`Map ${row.name ?? row.key}`}
                      onClick={() => {
                        setNotice(null);
                        setMapping(row);
                      }}
                    >
                      {view === "unmapped" ? "Map" : "Change"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        label="values"
        page={page}
        list={data}
        loading={loading}
        onPage={(next) => change({ page: next })}
      />

      <MapValueSheet value={mapping} onCancel={() => setMapping(null)} onSaved={saved} />
    </>
  );
}
