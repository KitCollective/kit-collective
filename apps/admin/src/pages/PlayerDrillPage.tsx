import { adminPlayerDrillSchema } from "@kit/api-contract";
import { useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { CatalogMark } from "../components/CatalogMark.js";
import { RecordPage } from "../components/RecordPage.js";

export function PlayerDrillPage() {
  const { playerId } = useParams();
  const { token } = useAuth();
  const {
    data: player,
    error,
    loading,
  } = useApiResource(
    playerId ? `/admin/catalog/players/${playerId}` : null,
    adminPlayerDrillSchema,
    { failure: "Failed to load player" },
  );

  return (
    <RecordPage
      back="/players"
      noun="Player"
      title={player?.label ?? null}
      mark={
        player ? (
          <CatalogMark markPath={player.markPath} monogram={player.monogram} token={token} />
        ) : null
      }
      details={[
        { label: "Country", value: player?.countryLabel },
        { label: "Born", value: player?.dateOfBirth },
      ]}
      error={error}
      loading={loading}
    >
      {player ? (
        <section className="record-section">
          <h3 className="record-section-title">Club seasons</h3>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Club</th>
                  <th scope="col">Season</th>
                  <th className="data-table-numeric" scope="col">
                    #
                  </th>
                </tr>
              </thead>
              <tbody>
                {player?.clubSeasons.length ? (
                  player.clubSeasons.map((row) => (
                    <tr key={`${row.clubLabel}:${row.seasonLabel}:${row.squadNumber ?? ""}`}>
                      <td className="data-table-primary">{row.clubLabel}</td>
                      <td className="data-table-mono">{row.seasonLabel}</td>
                      <td className="data-table-mono data-table-numeric">
                        {row.squadNumber ?? "—"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3}>
                      <div className="empty-state data-table-empty">
                        No club seasons on this player.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </RecordPage>
  );
}
