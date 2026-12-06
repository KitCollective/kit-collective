import { adminLeagueDrillSchema } from "@kit/api-contract";
import { useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { CatalogMark } from "../components/CatalogMark.js";
import { RecordPage } from "../components/RecordPage.js";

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
    <RecordPage
      back="/competitions"
      noun="League"
      title={league?.label ?? null}
      mark={
        league ? (
          <CatalogMark markPath={league.markPath} monogram={league.monogram} token={token} />
        ) : null
      }
      details={[{ label: "Country", value: league?.countryLabel }]}
      error={error}
      loading={loading}
    >
      {league ? (
        <section className="record-section">
          <h3 className="record-section-title">Seasons</h3>
          {league?.seasons.length ? (
            <ul className="record-list">
              {league.seasons.map((season) => (
                <li key={season.id} className="data-table-mono">
                  {season.label}
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-body">No seasons on this league.</p>
          )}
        </section>
      ) : null}
    </RecordPage>
  );
}
