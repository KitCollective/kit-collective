import { STAFF_AUDIT_ACTIONS, STAFF_AUDIT_TARGET_TYPES } from "@kit/domain";
import { z } from "zod";
import { adminPageQuerySchema } from "./collectors.js";

/**
 * The Staff audit log, newest first. Every filter is optional; an unknown key is refused.
 * Values within one filter are OR, filters are AND (ticket 53).
 */
export const adminStaffAuditQuerySchema = adminPageQuerySchema.extend({
  actorId: z.array(z.string().uuid()).default([]),
  action: z.array(z.enum(STAFF_AUDIT_ACTIONS)).default([]),
  targetType: z.array(z.enum(STAFF_AUDIT_TARGET_TYPES)).default([]),
  /** One target, from a toast's "View in audit log" or a row's menu. */
  targetId: z.string().uuid().optional(),
});

export type AdminStaffAuditQuery = z.infer<typeof adminStaffAuditQuerySchema>;

const staffAuditFieldsSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);

export const adminStaffAuditRowSchema = z
  .object({
    id: z.string().uuid(),
    at: z.string().datetime(),
    /** `email` is null once the Staff account is deleted. */
    actor: z.object({ id: z.string().uuid(), email: z.string().email().nullable() }).strict(),
    action: z.enum(STAFF_AUDIT_ACTIONS),
    /** `label` names the target as it is now, or is null when it is gone. */
    target: z
      .object({
        type: z.enum(STAFF_AUDIT_TARGET_TYPES),
        id: z.string().uuid().nullable(),
        label: z.string().nullable(),
      })
      .strict(),
    before: staffAuditFieldsSchema.nullable(),
    after: staffAuditFieldsSchema.nullable(),
    reason: z.string().nullable(),
  })
  .strict();

export type AdminStaffAuditRow = z.infer<typeof adminStaffAuditRowSchema>;

const count = z.number().int().nonnegative();

export const adminStaffAuditListSchema = z
  .object({
    /** Records matching every filter. */
    total: count,
    /** Every record, whatever the filters. */
    totalAll: count,
    /** Each filter's values with their count under the other filters, not its own. */
    facets: z
      .object({
        action: z.array(z.object({ value: z.enum(STAFF_AUDIT_ACTIONS), count }).strict()),
        targetType: z.array(z.object({ value: z.enum(STAFF_AUDIT_TARGET_TYPES), count }).strict()),
        /** `email` is null once the Staff account is deleted. */
        actor: z.array(
          z
            .object({ value: z.string().uuid(), email: z.string().email().nullable(), count })
            .strict(),
        ),
      })
      .strict(),
    rows: z.array(adminStaffAuditRowSchema),
  })
  .strict();

export type AdminStaffAuditList = z.infer<typeof adminStaffAuditListSchema>;
