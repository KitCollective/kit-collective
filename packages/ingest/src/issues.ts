import type { Queryable } from "./db.js";

/**
 * Reason codes in the issue list (ingest_issue.code). Errors (error) block promotion to master data;
 * warnings (warning) are stored but do not block.
 */
export const ISSUE_CODES = {
  // Import and registry
  invalid_url: "URL could not be parsed as an FKA detail URL",
  csv_url_mismatch: "CSV fka_kit_id does not match the id in the URL",
  unknown_season: "Season label does not exist as canonical_season",
  unmapped_organization: "Organization (club/national team) not found",
  csv_conflicting_match: "Same FKA id matched to different organizations",
  csv_type_mismatch: "CSV type differs from the type in the URL slug",
  csv_url_not_in_sitemap: "CSV URL is not in the sitemap registry",
  // Legacy migration
  legacy_slug_unmapped: "Legacy FKA slug has no numeric FKA id in the registry",
  legacy_slug_ambiguous: "Legacy FKA slug matches several FKA ids",
  legacy_identity_collision: "Two legacy kits share one unique kit identity",
  legacy_source_conflict: "FKA id already linked to another kit",
  missing_club: "Club has no FKA kit URLs; proposals attached",
  // Fetching
  http_403: "Source returned 403 (blocked)",
  http_404: "Source page not found",
  http_429: "Rate limited",
  http_error: "Source returned an unexpected status",
  missing_in_batch: "URL missing from Firecrawl batch result",
  firecrawl_error: "Firecrawl reported an error for this URL",
  // Parsing
  challenge_page: "Fetched page is a bot challenge",
  not_a_kit_page: "Fetched page has no kit fact table",
  empty_page: "Fetched page is empty",
  raw_missing: "Raw page content missing from object storage",
  // Validation
  missing_field: "Required field missing",
  id_mismatch: "Kit id on page differs from the registry",
  season_mismatch: "Season on page differs from the URL",
  type_mismatch: "Kit type on page differs from the URL",
  unmapped_team: "FKA team could not be mapped to an organization",
  organization_conflict: "Page team maps to a different organization than the URL match",
  invalid_type: "Kit type not in the kit_type enum",
  missing_image: "Kit has no image",
  duplicate_key: "Unique kit identity already used by another FKA kit",
  conflict: "Existing value from another source differs; not overwritten",
  unmapped_competition: "Competition could not be mapped",
  unmapped_manufacturer: "Manufacturer could not be mapped",
  expected_variant_mismatch: "Variant differs from the CSV expectation",
  // Images
  image_fetch_failed: "Kit image could not be downloaded to our own storage (retryable)",
  // Promotion
  promote_failed: "Transaction failed while writing master data",
} as const;

export type IssueCode = keyof typeof ISSUE_CODES;
export type IssueSeverity = "error" | "warning";
export type IssueStage =
  | "import"
  | "legacy_migration"
  | "fetch"
  | "parse"
  | "validate"
  | "promote"
  | "image";

export type IssueInput = {
  code: IssueCode;
  severity: IssueSeverity;
  stage: IssueStage;
  message: string;
  sourceUrlId?: string | null;
  jobItemId?: string | null;
  rawPageId?: string | null;
  parseResultId?: string | null;
  entityKind?: string | null;
  entityId?: string | null;
  field?: string | null;
  details?: Record<string, unknown> | null;
  /** Default: stage:code:subject:field — the same issue on the same subject is counted up, not duplicated. */
  fingerprint?: string;
};

export function issueFingerprint(issue: IssueInput): string {
  if (issue.fingerprint) {
    return issue.fingerprint;
  }
  const subject = issue.sourceUrlId ?? issue.entityId ?? "-";
  return `${issue.stage}:${issue.code}:${subject}:${issue.field ?? "-"}`;
}

/** Writes an open issue or counts it up (unique on fingerprint among unresolved ones). */
export async function recordIssue(db: Queryable, issue: IssueInput): Promise<void> {
  await db.query(
    `INSERT INTO ingest_issue
       (code, severity, stage, fingerprint, source_url_id, job_item_id, raw_page_id, parse_result_id,
        entity_kind, entity_id, field, message, details)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (fingerprint) WHERE resolved_at IS NULL DO UPDATE SET
       occurrences = ingest_issue.occurrences + 1,
       last_seen_at = now(),
       message = EXCLUDED.message,
       details = EXCLUDED.details,
       job_item_id = COALESCE(EXCLUDED.job_item_id, ingest_issue.job_item_id),
       raw_page_id = COALESCE(EXCLUDED.raw_page_id, ingest_issue.raw_page_id),
       parse_result_id = COALESCE(EXCLUDED.parse_result_id, ingest_issue.parse_result_id)`,
    [
      issue.code,
      issue.severity,
      issue.stage,
      issueFingerprint(issue),
      issue.sourceUrlId ?? null,
      issue.jobItemId ?? null,
      issue.rawPageId ?? null,
      issue.parseResultId ?? null,
      issue.entityKind ?? null,
      issue.entityId ?? null,
      issue.field ?? null,
      issue.message,
      issue.details ? JSON.stringify(issue.details) : null,
    ],
  );
}

/** Closes open issues for a URL in the given stages when the page later goes through. */
export async function resolveOpenIssuesForUrl(
  db: Queryable,
  sourceUrlId: string,
  stages: IssueStage[],
  resolution: string,
): Promise<number> {
  const result = await db.query(
    `UPDATE ingest_issue SET resolved_at = now(), resolved_by = 'system', resolution = $3
     WHERE source_url_id = $1 AND resolved_at IS NULL AND stage = ANY($2::text[])`,
    [sourceUrlId, stages, resolution],
  );
  return result.rowCount ?? 0;
}
