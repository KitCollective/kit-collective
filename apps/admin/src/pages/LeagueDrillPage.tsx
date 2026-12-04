import { adminLeagueDrillSchema } from "@kit/api-contract";
import { useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { BackLink } from "../components/BackLink.js";
import { CatalogMark } from "../components/CatalogMark.js";

export function LeagueDrillPage() {
  const { leagueId } = useParams();
  const { token } = useAuth();
  const {
    data: league,
    error,
    loading,
  } = useApiResource(
    leagueId ? `/admin/catalog/leagues/${leagueId}` : null,
    adminLeagueDrillSchema,
    { failure: "Failed to load league" },
  );

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/competitions" />
        <h2>{league?.label ?? "League"}</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {loading ? <p className="type-body">Loading league…</p> : null}

      {league ? (
        <section className="summary-panel">
          <dl className="stats-row">
            <div>
              <dt>Country</dt>
              <dd>{league.countryLabel ?? "—"}</dd>
            </div>
            <div>
              <dt>Mark</dt>
              <dd>
                <CatalogMark markPath={league.markPath} monogram={league.monogram} token={token} />
              </dd>
            </div>
          </dl>
        </section>
      ) : null}

      {league ? (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Season</th>
              </tr>
            </thead>
            <tbody>
              {league.seasons.length === 0 ? (
                <tr>
                  <td>
                    <div className="empty-state data-table-empty">No seasons on this league.</div>
                  </td>
                </tr>
              ) : (
                league.seasons.map((season) => (
                  <tr key={season.id}>
                    <td className="data-table-mono">{season.label}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
