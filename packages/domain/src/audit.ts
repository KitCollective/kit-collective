/** What a Staff audit record can say was done. Closed: a new Staff mutation adds its action here. */
export const STAFF_AUDIT_ACTIONS = [
  "staff_access.changed",
  "entitlement.comp_granted",
  "offer.changed",
  "user_jersey.taken_down",
  "sessions.revoked",
  "vision_improve.applied",
  "vision_improve.dismissed",
  "kit_fetch.started",
  "report.closed",
  "user_jersey.hidden",
  "user_jersey.restored",
  "user.suspended",
  "user.suspension_lifted",
  "user.deleted",
  "user.exported",
  "conversation.read",
  "ingest_job.started",
  "ingest_job.paused",
  "ingest_job.resumed",
  "ingest_job.cancelled",
  "ingest_job.retried",
  "ingest_issue.resolved",
  "ingest_mapping.saved",
  "auth_detection.reviewed",
  "catalog_alias.removed",
] as const;
export type StaffAuditAction = (typeof STAFF_AUDIT_ACTIONS)[number];

/** What a Staff action can be done to. */
export const STAFF_AUDIT_TARGET_TYPES = [
  "user",
  "offer",
  "vision_improve",
  "club",
  "report",
  "user_jersey",
  "conversation",
  "ingest_job",
  "ingest_issue",
  "ingest_mapping",
  "auth_detection",
] as const;
export type StaffAuditTargetType = (typeof STAFF_AUDIT_TARGET_TYPES)[number];

/**
 * The fields an action changed, before or after it. Flat values only, and never an e-mail
 * address, message text or photo bytes.
 */
export type StaffAuditFields = Record<string, string | number | boolean | null>;

/** Where a report is in the Staff queue. A closed report is actioned or dismissed. */
export const REPORT_STATUSES = ["open", "actioned", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** How Staff can close an open report. */
export const REPORT_OUTCOMES = ["actioned", "dismissed"] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];
