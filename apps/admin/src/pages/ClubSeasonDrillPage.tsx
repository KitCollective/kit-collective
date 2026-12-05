import { adminClubSeasonDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { RecordPage } from "../components/RecordPage.js";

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
    <RecordPage
      back={clubId ? `/stamdata/clubs/${clubId}` : "/clubs"}
      noun="Club season"
      title={drill ? `${drill.clubLabel} ${drill.seasonLabel}` : null}
      details={[
        { label: "Club", value: drill?.clubLabel },
        { label: "Season", value: drill?.seasonLabel },
        {
          label: "Squad",
          value: drill ? <span className="type-mono">{drill.squadCount} players</span> : null,
        },
      ]}
      error={error}
      loading={season.loading}
      actions={
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Hide squad" : "Expand squad"}
        </button>
      }
    >
      {expanded && drill?.squad && drill.squad.length > 0 ? (
        <section className="record-section">
          <h3 className="record-section-title">Squad</h3>
          <ul className="record-list">
            {drill.squad.map((player) => (
              <li key={player.id}>
                {player.squadNumber !== null ? (
                  <span className="type-mono">#{player.squadNumber}</span>
                ) : null}{" "}
                {player.label}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </RecordPage>
  );
}
