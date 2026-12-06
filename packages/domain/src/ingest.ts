/** What an FKA ingest job covers (ADR-0072). */
export const INGEST_JOB_SCOPES = ["url", "urls", "clubs", "season_range"] as const;
export type IngestJobScope = (typeof INGEST_JOB_SCOPES)[number];

/** What an ingest job does with its pages: fetch them, parse the archived page again, or revalidate. */
export const INGEST_JOB_MODES = ["fetch", "reparse", "revalidate"] as const;
export type IngestJobMode = (typeof INGEST_JOB_MODES)[number];

export const INGEST_JOB_STATUSES = [
  "queued",
  "running",
  "paused",
  "paused_blocked",
  "completed",
  "failed",
  "cancelled",
] as const;
export type IngestJobStatus = (typeof INGEST_JOB_STATUSES)[number];

/** Where one page of a job is. The item status is the queue itself (ADR-0072). */
export const INGEST_ITEM_STATUSES = [
  "pending",
  "fetching",
  "fetched",
  "parsing",
  "validated",
  "quarantined",
  "failed",
  "skipped",
  "cancelled",
] as const;
export type IngestItemStatus = (typeof INGEST_ITEM_STATUSES)[number];

/** Where in the pipeline an ingest issue was found. */
export const INGEST_ISSUE_STAGES = [
  "import",
  "legacy_migration",
  "fetch",
  "parse",
  "validate",
  "promote",
  // The image worker downloads a kit's image to our storage (migration 0050).
  "image",
] as const;
export type IngestIssueStage = (typeof INGEST_ISSUE_STAGES)[number];

/** An error blocks promotion to master data; a warning is kept but does not block. */
export const INGEST_ISSUE_SEVERITIES = ["error", "warning"] as const;
export type IngestIssueSeverity = (typeof INGEST_ISSUE_SEVERITIES)[number];
