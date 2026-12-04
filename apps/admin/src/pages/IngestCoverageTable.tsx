import { adminIngestCoverageListSchema, INGEST_COVERAGE_STATUSES } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { type Picked, StartIngestJobSheet } from "../components/StartIngestJob.js";
import { pageParams, TablePagination } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

const COLUMNS = 6;
const KINDS = ["club", "national_team"] as const;

/** What "complete" means on this page, in one line (spec, Settings table). */
export const COMPLETE_MEANS =
  "Complete: every kit page found at the source is linked to a kit in master data.";

function formatCoverageStatus(status: (typeof INGEST_COVERAGE_STATUSES)[number]): string {
  switch (status) {
    case "missing":
      return "Missing kits";
    case "failed":
      return "Has failed pages";
    case "complete":
      return "Complete";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** Master-data coverage per club or national team (ticket 38). */
export function IngestCoverageTable({ onStarted }: { onStarted: () => void }) {
  const navigate = useNavigate();
  const { params: address, page, change } = useListAddress();
  const status = oneOf(INGEST_COVERAGE_STATUSES, address.get("coverage"));
  const kind = oneOf(KINDS, address.get("kind"));
  const country = address.get("country")?.trim() ?? "";
  const [starting, setStarting] = useState<Picked | null>(null);

  const query = pageParams(page);
  if (status) query.set("status", status);
  if (kind) query.set("kind", kind);
  if (country) query.set("country", country);
  const { data, error, loading } = useApiResource(
    `/admin/ingest/coverage?${query}`,
    adminIngestCoverageListSchema,
    { failure: "Failed to load the coverage" },
  );

  return (
    <>
      <p className="type-caption">{COMPLETE_MEANS}</p>
      <div className="toolbar audit-filters">
        <div className="field season-field">
          <label htmlFor="coverage-status">Coverage</label>
          <select
            id="coverage-status"
            value={status ?? ""}
            onChange={(event) => change({ set: { coverage: event.target.value || null } })}
          >
            <option value="">All</option>
            {INGEST_COVERAGE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {formatCoverageStatus(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="field season-field">
          <label htmlFor="coverage-kind">Kind</label>
          <select
            id="coverage-kind"
            value={kind ?? ""}
            onChange={(event) => change({ set: { kind: event.target.value || null } })}
          >
            <option value="">Clubs and national teams</option>
            <option value="club">Clubs</option>
            <option value="national_team">National teams</option>
          </select>
        </div>
        <div className="field season-field">
          <label htmlFor="coverage-country">Country</label>
          <input
            id="coverage-country"
            value={country}
            placeholder="DK"
            maxLength={10}
            onChange={(event) =>
              change({ set: { country: event.target.value.trim() || null }, replace: true })
            }
          />
        </div>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Club or national team</th>
              <th scope="col">Found</th>
              <th scope="col">Ingested</th>
              <th scope="col">With image</th>
              <th scope="col">Last fetched</th>
              <th scope="col" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Loading coverage…</div>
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
                    <h2>No clubs or national teams</h2>
                    <p>None matches these filters.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => {
                const name = row.name ?? "Unnamed";
                const open = () => navigate(`/ingest/coverage/${row.organizationId}`);
                return (
                  <tr
                    key={row.organizationId}
                    tabIndex={0}
                    aria-label={`Open ${name}'s seasons`}
                    onClick={open}
                    onKeyDown={(event) => {
                      if (event.target === event.currentTarget && event.key === "Enter") {
                        open();
                      }
                    }}
                  >
                    <td className="data-table-primary">
                      <div>{name}</div>
                      <div className="data-table-meta">
                        {[row.kind === "club" ? "Club" : "National team", row.countryIso]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </td>
                    <td className="data-table-mono">{row.kitsFound}</td>
                    <td className="data-table-mono">{row.kitsIngested}</td>
                    <td className="data-table-mono">{row.kitsWithImage}</td>
                    <td className="data-table-meta">
                      {row.lastFetchedAt ? formatAuthDateTime(row.lastFetchedAt) : "—"}
                    </td>
                    <td className="data-table-row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={`Start job for ${name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setStarting({ id: row.organizationId, name });
                        }}
                      >
                        Start job
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        label="clubs"
        page={page}
        list={data}
        loading={loading}
        onPage={(next) => change({ page: next })}
      />

      <StartIngestJobSheet
        open={starting !== null}
        preset={starting}
        onClose={() => setStarting(null)}
        onStarted={() => {
          setStarting(null);
          onStarted();
        }}
      />
    </>
  );
}
