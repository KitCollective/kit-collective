import { adminSeasonDrillSchema } from "@kit/api-contract";
import { useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { RecordPage } from "../components/RecordPage.js";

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
    <RecordPage
      back="/clubs"
      noun="Season"
      title={season?.label ?? null}
      mark={season ? <span className="monogram-slot">{season.monogram}</span> : null}
      details={[{ label: "Competition", value: season?.leagueLabel }]}
      error={error}
      loading={loading}
    />
  );
}
