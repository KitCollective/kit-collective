/** What a Staff audit record can say was done. Closed: a new Staff mutation adds its action here. */
export const STAFF_AUDIT_ACTIONS = [
  "staff_access.changed",
  "entitlement.comp_granted",
  "offer.changed",
  "user_jersey.taken_down",
  "sessions.revoked",
] as const;
export type StaffAuditAction = (typeof STAFF_AUDIT_ACTIONS)[number];

/** What a Staff action can be done to. */
export const STAFF_AUDIT_TARGET_TYPES = ["user", "offer"] as const;
export type StaffAuditTargetType = (typeof STAFF_AUDIT_TARGET_TYPES)[number];

/**
 * The fields an action changed, before or after it. Flat values only, and never an e-mail
 * address, message text or photo bytes.
 */
export type StaffAuditFields = Record<string, string | number | boolean | null>;
