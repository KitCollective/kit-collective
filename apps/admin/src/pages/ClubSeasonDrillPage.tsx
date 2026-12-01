import { adminClubSeasonDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { BackLink } from "../components/BackLink.js";

export function ClubSeasonDrillPage() {
  const { clubId, seasonId } = useParams();
  const [expanded, setExpanded] = useState(false);
  const path = clubId && seasonId ? `/admin/catalog/club-seasons/${clubId}/${seasonId}` : null;
  const failure = "Failed to load squad";
  const season = useApiResource(path, adminClubSeasonDrillSchema, { failure });
  const squad = useApiResource(
    path && expanded ? `${path}?expand=true` : null,
    adminClubSeasonDrillSchema,
    { failure },
  );
  const drill = squad.data ?? season.data;
  const error = season.error ?? squad.error;

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/stamdata" />
        <h2>{drill ? `${drill.clubLabel} · ${drill.seasonLabel}` : "Club season"}</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {season.loading ? <p className="type-body">Loading club season…</p> : null}

      {drill ? (
        <section className="summary-panel">
          <dl className="stats-row">
            <div>
              <dt>Squad</dt>
              <dd className="type-mono">{drill.squadCount} players</dd>
            </div>
          </dl>
          <div className="toolbar toolbar--actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? "Hide squad" : "Expand squad"}
            </button>
          </div>
          {expanded && drill.squad && drill.squad.length > 0 ? (
            <ul className="squad-list">
              {drill.squad.map((player) => (
                <li key={player.id}>
                  {player.squadNumber !== null ? (
                    <span className="type-mono">#{player.squadNumber}</span>
                  ) : null}{" "}
                  {player.label}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
