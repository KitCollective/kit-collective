import { adminSeasonDrillSchema } from "@kit/api-contract";
import { useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { BackLink } from "../components/BackLink.js";

export function SeasonDrillPage() {
  const { seasonId } = useParams();
  const {
    data: season,
    error,
    loading,
  } = useApiResource(
    seasonId ? `/admin/catalog/seasons/${seasonId}` : null,
    adminSeasonDrillSchema,
    { failure: "Failed to load season" },
  );

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/stamdata" />
        <h2>{season?.label ?? "Season"}</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {loading ? <p className="type-body">Loading season…</p> : null}

      {season ? (
        <section className="summary-panel">
          <dl className="stats-row">
            <div>
              <dt>League</dt>
              <dd>{season.leagueLabel ?? "—"}</dd>
            </div>
            <div>
              <dt>Mark</dt>
              <dd>
                <span className="monogram-slot">{season.monogram}</span>
              </dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}
