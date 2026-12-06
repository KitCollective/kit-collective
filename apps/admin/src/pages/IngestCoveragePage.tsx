import { adminIngestCoverageDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { CountryName } from "../components/Flag.js";
import { RecordPage } from "../components/RecordPage.js";
import { StartIngestJobSheet } from "../components/StartIngestJob.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import { COMPLETE_MEANS } from "./IngestCoverageTable.js";

const COLUMNS = 6;

const KIND_LABELS = { club: "Club", national_team: "National team" } as const;

/** One club's or national team's coverage per season (ticket 38), as a record page (ticket 47). */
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
  const country = data?.organization.countryIso ?? null;

  return (
    <RecordPage
      back="/ingest?view=coverage"
      noun="Coverage"
      title={data ? name : null}
      actions={
        data ? (
          <button
            type="button"
            className="btn btn-primary btn-primary--auto"
            onClick={() => setStarting(true)}
          >
            Start job
          </button>
        ) : null
      }
      details={
        data
          ? [
              { label: "Kind", value: KIND_LABELS[data.organization.kind] },
              {
                label: "Country",
                value: country ? <CountryName code={country} name={country} /> : null,
              },
            ]
          : []
      }
      error={error}
      loading={loading}
    >
      {data ? (
        <section className="record-section">
          <p className="type-caption">{COMPLETE_MEANS}</p>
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
        </section>
      ) : null}

      {data ? (
        <StartIngestJobSheet
          open={starting}
          preset={{ id: data.organization.id, name }}
          onClose={() => setStarting(false)}
          onStarted={() => {
            setStarting(false);
            navigate("/ingest");
          }}
        />
      ) : null}
    </RecordPage>
  );
}
