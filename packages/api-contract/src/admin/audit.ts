import { STAFF_AUDIT_ACTIONS, STAFF_AUDIT_TARGET_TYPES } from "@kit/domain";
import { z } from "zod";
import { adminPageQuerySchema } from "./collectors.js";

/** The Staff audit log, newest first. Every filter is optional; an unknown key is refused. */
export const adminStaffAuditQuerySchema = adminPageQuerySchema.extend({
  actorId: z.string().uuid().optional(),
  action: z.enum(STAFF_AUDIT_ACTIONS).optional(),
  targetType: z.enum(STAFF_AUDIT_TARGET_TYPES).optional(),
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

export const adminStaffAuditListSchema = z
  .object({ rows: z.array(adminStaffAuditRowSchema), total: z.number().int().nonnegative() })
  .strict();

export type AdminStaffAuditList = z.infer<typeof adminStaffAuditListSchema>;
