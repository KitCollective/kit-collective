import type { KitType } from "@kit/domain";
import type { Queryable } from "@kit/ingest-core";

export type MatchStatus =
  | "unmatched"
  | "org_matched"
  | "season_matched"
  | "kit_linked"
  | "rejected";
export type MatchMethod = "csv_import" | "slug_rule" | "parsed_page" | "legacy_kit" | "manual";

export type SourceUrlMatchInput = {
  sourceUrlId: string;
  organizationId: string | null;
  organizationSeasonId: string | null;
  kitId: string | null;
  matchStatus: MatchStatus;
  matchMethod: MatchMethod;
  expectedSeasonLabel?: string | null;
  expectedType?: KitType | null;
  expectedVariant?: string | null;
  expectedGkSlot?: number | null;
  expectedVariantSlug?: string | null;
  expectedOrdinal?: number | null;
  confidence?: number | null;
  matchedBy?: string | null;
};

type MatchRow = {
  organization_id: string | null;
  organization_season_id: string | null;
  kit_id: string | null;
  match_status: MatchStatus;
  match_method: MatchMethod;
};

/**
 * Sets the URL's current mapping. If organization, season, kit or status changes, the old mapping
 * is saved in source_url_match_history first — a remap never deletes the history.
 * The expectation fields (expected_*) are kept if they are not given.
 */
export async function upsertSourceUrlMatch(
  db: Queryable,
  input: SourceUrlMatchInput,
): Promise<boolean> {
  const current = await db.query<MatchRow>(
    `SELECT organization_id, organization_season_id, kit_id, match_status, match_method
     FROM source_url_match WHERE source_url_id = $1 FOR UPDATE`,
    [input.sourceUrlId],
  );
  const previous = current.rows[0] ?? null;
  const next = {
    organization_id: input.organizationId,
    organization_season_id: input.organizationSeasonId,
    kit_id: input.kitId,
    match_status: input.matchStatus,
    match_method: input.matchMethod,
  };
  const unchanged =
    previous !== null &&
    previous.organization_id === next.organization_id &&
    previous.organization_season_id === next.organization_season_id &&
    previous.kit_id === next.kit_id &&
    previous.match_status === next.match_status;
  if (unchanged) {
    return false;
  }
  if (previous) {
    await db.query(
      `INSERT INTO source_url_match_history (source_url_id, previous, next, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [input.sourceUrlId, JSON.stringify(previous), JSON.stringify(next), input.matchedBy ?? null],
    );
  }
  await db.query(
    `INSERT INTO source_url_match
       (source_url_id, organization_id, organization_season_id, kit_id, match_status, match_method,
        expected_season_label, expected_type, expected_variant, expected_gk_slot, expected_variant_slug,
        expected_ordinal, confidence, matched_at, matched_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now(), $14)
     ON CONFLICT (source_url_id) DO UPDATE SET
       organization_id = EXCLUDED.organization_id,
       organization_season_id = EXCLUDED.organization_season_id,
       kit_id = EXCLUDED.kit_id,
       match_status = EXCLUDED.match_status,
       match_method = EXCLUDED.match_method,
       expected_season_label = COALESCE(EXCLUDED.expected_season_label, source_url_match.expected_season_label),
       expected_type = COALESCE(EXCLUDED.expected_type, source_url_match.expected_type),
       expected_variant = COALESCE(EXCLUDED.expected_variant, source_url_match.expected_variant),
       expected_gk_slot = COALESCE(EXCLUDED.expected_gk_slot, source_url_match.expected_gk_slot),
       expected_variant_slug = COALESCE(EXCLUDED.expected_variant_slug, source_url_match.expected_variant_slug),
       expected_ordinal = COALESCE(EXCLUDED.expected_ordinal, source_url_match.expected_ordinal),
       confidence = COALESCE(EXCLUDED.confidence, source_url_match.confidence),
       matched_at = now(),
       matched_by = EXCLUDED.matched_by`,
    [
      input.sourceUrlId,
      input.organizationId,
      input.organizationSeasonId,
      input.kitId,
      input.matchStatus,
      input.matchMethod,
      input.expectedSeasonLabel ?? null,
      input.expectedType ?? null,
      input.expectedVariant ?? null,
      input.expectedGkSlot ?? null,
      input.expectedVariantSlug ?? null,
      input.expectedOrdinal ?? null,
      input.confidence ?? null,
      input.matchedBy ?? null,
    ],
  );
  return true;
}
