import {
  adminIngestMappingListSchema,
  INGEST_MAPPING_KINDS,
  INGEST_MAPPING_VIEWS,
} from "@kit/api-contract";
import { useApiResource } from "../api/use-api-resource.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { pageParams, TablePagination } from "../components/TablePagination.js";

const COLUMNS = 5;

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

/** Source values and what they mean in master data, the most-carried first (ticket 39). */
export function IngestMappingsTable() {
  const { params: address, page, change } = useListAddress();
  const view = oneOf(INGEST_MAPPING_VIEWS, address.get("mapping")) ?? "unmapped";
  const kind = oneOf(INGEST_MAPPING_KINDS, address.get("kind"));

  const query = pageParams(page);
  query.set("view", view);
  if (kind) query.set("kind", kind);
  const { data, error, loading } = useApiResource(
    `/admin/ingest/mappings?${query}`,
    adminIngestMappingListSchema,
    { failure: "Failed to load the mappings" },
  );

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

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Value</th>
              <th scope="col">Kind</th>
              <th scope="col">Pages</th>
              <th scope="col">Waiting issues</th>
              <th scope="col">Means</th>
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
    </>
  );
}
