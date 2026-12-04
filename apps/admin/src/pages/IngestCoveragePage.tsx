import { adminIngestCoverageDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { BackLink } from "../components/BackLink.js";
import { StartIngestJobSheet } from "../components/StartIngestJob.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import { COMPLETE_MEANS } from "./IngestCoverageTable.js";

const COLUMNS = 6;

/** One club's or national team's coverage per season (ticket 38). */
export function IngestCoveragePage() {
  const { organizationId } = useParams();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const { data, error, loading } = useApiResource(
    organizationId ? `/admin/ingest/coverage/${organizationId}` : null,
    adminIngestCoverageDrillSchema,
    { failure: "Failed to load the coverage" },
  );
  const name = data?.organization.name ?? "Unnamed";

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/ingest?view=coverage" />
        <h2>{data ? name : "Coverage"}</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {loading ? <p className="type-body">Loading coverage…</p> : null}

      {data ? (
        <>
          <section className="summary-panel" aria-label="Club">
            <p className="type-caption">{COMPLETE_MEANS}</p>
            <div className="toolbar toolbar--actions">
              <button
                type="button"
                className="btn btn-primary btn-primary--auto"
                onClick={() => setStarting(true)}
              >
                Start job
              </button>
            </div>
          </section>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Season</th>
                  <th scope="col">Found</th>
                  <th scope="col">Ingested</th>
                  <th scope="col">With image</th>
                  <th scope="col">Failed pages</th>
                  <th scope="col">Last fetched</th>
                </tr>
              </thead>
              <tbody>
                {data.seasons.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMNS}>
                      <div className="empty-state data-table-empty">
                        <h2>No seasons</h2>
                        <p>No season of this club is in the master data yet.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  data.seasons.map((season) => (
                    <tr key={season.season}>
                      <td className="data-table-primary">
                        <div>{season.season}</div>
                        {season.competitions.length > 0 ? (
                          <div className="data-table-meta">{season.competitions.join(", ")}</div>
                        ) : null}
                      </td>
                      <td className="data-table-mono">{season.kitsFound}</td>
                      <td className="data-table-mono">{season.kitsIngested}</td>
                      <td className="data-table-mono">{season.kitsWithImage}</td>
                      <td className="data-table-mono">{season.pagesFailed}</td>
                      <td className="data-table-meta">
                        {season.lastFetchedAt ? formatAuthDateTime(season.lastFetchedAt) : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <StartIngestJobSheet
            open={starting}
            preset={{ id: data.organization.id, name }}
            onClose={() => setStarting(false)}
            onStarted={() => {
              setStarting(false);
              navigate("/ingest");
            }}
          />
        </>
      ) : null}
    </div>
  );
}
