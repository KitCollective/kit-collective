import type { AdminStaffAuditRow } from "@kit/api-contract";
import type { StaffAuditAction, StaffAuditTargetType } from "@kit/domain";
import { formatAuthDateTime } from "./auth-event-labels.js";

export function formatAuditAction(action: StaffAuditAction): string {
  switch (action) {
    case "staff_access.changed":
      return "Staff access changed";
    case "entitlement.comp_granted":
      return "Comp granted";
    case "offer.changed":
      return "Offer changed";
    case "user_jersey.taken_down":
      return "Jersey taken down";
    case "sessions.revoked":
      return "Sessions ended";
    case "vision_improve.applied":
      return "Vision improve applied";
    case "vision_improve.dismissed":
      return "Vision improve dismissed";
    case "kit_fetch.started":
      return "Fetch kits started";
    case "report.closed":
      return "Report closed";
    case "user_jersey.hidden":
      return "Jersey hidden";
    case "user_jersey.restored":
      return "Jersey restored";
    case "user.suspended":
      return "Collector suspended";
    case "user.suspension_lifted":
      return "Suspension lifted";
    case "user.deleted":
      return "Account deleted";
    case "user.exported":
      return "Data exported";
    case "conversation.read":
      return "Conversation read";
    case "ingest_job.started":
      return "Ingest job started";
    case "ingest_job.paused":
      return "Ingest job paused";
    case "ingest_job.resumed":
      return "Ingest job resumed";
    case "ingest_job.cancelled":
      return "Ingest job cancelled";
    case "ingest_job.retried":
      return "Ingest job retried";
    case "ingest_issue.resolved":
      return "Ingest issue resolved";
    case "ingest_mapping.saved":
      return "Ingest mapping saved";
    case "catalog_alias.removed":
      return "Alias removed";
    case "auth_detection.reviewed":
      return "Detection reviewed";
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

export function formatAuditTargetType(type: StaffAuditTargetType): string {
  switch (type) {
    case "user":
      return "Collector";
    case "offer":
      return "Offer";
    case "vision_improve":
      return "Vision improve";
    case "club":
      return "Club";
    case "report":
      return "Report";
    case "user_jersey":
      return "Jersey";
    case "conversation":
      return "Conversation";
    case "ingest_job":
      return "Ingest job";
    case "ingest_issue":
      return "Ingest issue";
    case "ingest_mapping":
      return "Mapping";
    case "auth_detection":
      return "Detection";
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

type Target = AdminStaffAuditRow["target"];

/** The target as Staff reads it. A Collector that is gone has no e-mail left to show. */
export function formatAuditTarget(target: Target): string {
  if (target.type === "user") {
    return target.label ?? "Deleted collector";
  }
  return target.label ?? formatAuditTargetType(target.type);
}

/** Where a target opens in Admin, or null when it has no page or is gone. */
export function auditTargetPath(target: Target): string | null {
  switch (target.type) {
    case "user":
      return target.id && target.label ? `/collectors/${target.id}` : null;
    case "club":
      return target.id ? `/stamdata/clubs/${target.id}` : null;
    case "offer":
      return "/offer";
    case "vision_improve":
      return null;
    case "report":
      return "/reports";
    // The record names the jersey, not its owner, so there is no drill address to open.
    case "user_jersey":
      return null;
    case "conversation":
      return target.id ? `/collectors/conversations/${target.id}` : null;
    case "ingest_job":
      return target.id ? `/ingest/jobs/${target.id}` : null;
    case "ingest_issue":
      return "/ingest?view=issues&open=false";
    case "ingest_mapping":
      return "/ingest?view=mappings&mapping=mapped";
    case "auth_detection":
      return "/security?view=detections";
    default: {
      const exhaustive: never = target.type;
      return exhaustive;
    }
  }
}

const FIELD_LABELS: Record<string, string> = {
  role: "Role",
  source: "Source",
  expires: "Expires",
  monthProductId: "Month IAP product id",
  yearProductId: "Year IAP product id",
  trialEnabled: "Trial on",
  trialDays: "Trial days",
  userJerseyId: "Jersey",
  club: "Club",
  season: "Season",
  type: "Type",
  sessionsEnded: "Sessions ended",
  status: "Status",
  aliasEntityType: "Alias on",
  aliasEntityId: "Alias entity",
  aliasText: "Alias",
  seasonId: "Season",
  runId: "Run",
  note: "Note",
  reportId: "Report",
  messageCount: "Messages",
  requeued: "Pages queued again",
  organizations: "Clubs",
  pages: "Pages",
  creditsEstimated: "Credits estimated",
  maxCredits: "Credit cap",
  seasonFrom: "From season",
  seasonTo: "To season",
  mode: "Mode",
  open: "Open",
  organizationId: "Club",
  fkaTeamId: "FKA team",
};

/** A stored field name in words: a known one by name, an unknown one split at its capitals. */
export function formatAuditField(field: string): string {
  const known = FIELD_LABELS[field];
  if (known) {
    return known;
  }
  const words = field.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.slice(0, 1).toUpperCase() + words.slice(1);
}

type FieldValue = string | number | boolean | null | undefined;

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export function formatAuditValue(value: FieldValue): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "boolean") {
    return value ? "On" : "Off";
  }
  if (typeof value === "string" && ISO_TIME.test(value)) {
    return formatAuthDateTime(value);
  }
  return String(value);
}

/** One row per field that is in before or after, in the order they were stored. */
export function auditChanges(row: AdminStaffAuditRow): Array<[string, string, string]> {
  const before = row.before ?? {};
  const after = row.after ?? {};
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return fields.map((field) => [
    formatAuditField(field),
    formatAuditValue(before[field]),
    formatAuditValue(after[field]),
  ]);
}
