import {
  type AdminStaffAuditList,
  type AdminStaffAuditQuery,
  adminStaffAuditListSchema,
} from "@kit/api-contract";
import { type Db, staffAudit, user } from "@kit/db";
import type { StaffAuditAction, StaffAuditFields, StaffAuditTargetType } from "@kit/domain";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { DB } from "../db/db.module.js";

export type StaffAction = {
  actorId: string;
  action: StaffAuditAction;
  target: { type: StaffAuditTargetType; id: string | null };
  before: StaffAuditFields | null;
  after: StaffAuditFields | null;
  reason?: string | null;
};

/**
 * The one way a Staff action is recorded. Pass the transaction that makes the change, so the
 * change and its record are written together or not at all.
 */
export async function recordStaffAction(
  tx: Pick<Db, "insert">,
  action: StaffAction,
): Promise<void> {
  await tx.insert(staffAudit).values({
    actorId: action.actorId,
    action: action.action,
    targetType: action.target.type,
    targetId: action.target.id,
    before: action.before,
    after: action.after,
    reason: action.reason ?? null,
  });
}

/**
 * The same record, written on a plain pg connection: for a change that runs in a transaction the
 * ingest package holds (ADR-0072), not a Drizzle one.
 */
export async function recordStaffActionOnConnection(
  client: { query: (text: string, params?: unknown[]) => Promise<unknown> },
  action: StaffAction,
): Promise<void> {
  await client.query(
    `INSERT INTO staff_audit (actor_id, action, target_type, target_id, before, after, reason)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)`,
    [
      action.actorId,
      action.action,
      action.target.type,
      action.target.id,
      action.before === null ? null : JSON.stringify(action.before),
      action.after === null ? null : JSON.stringify(action.after),
      action.reason ?? null,
    ],
  );
}

const actor = alias(user, "audit_actor");
const targetUser = alias(user, "audit_target_user");

/** Reads the Staff audit log. Nothing here changes it. */
@Injectable()
export class StaffAuditService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list({
    limit,
    offset,
    actorId,
    action,
    targetType,
    targetId,
  }: AdminStaffAuditQuery): Promise<AdminStaffAuditList> {
    const filters: SQL[] = [];
    if (actorId) filters.push(eq(staffAudit.actorId, actorId));
    if (action) filters.push(eq(staffAudit.action, action));
    if (targetType) filters.push(eq(staffAudit.targetType, targetType));
    if (targetId) filters.push(eq(staffAudit.targetId, targetId));
    const where = filters.length > 0 ? and(...filters) : undefined;

    const rows = await this.db
      .select({
        record: staffAudit,
        actorEmail: actor.email,
        targetLabel: targetUser.email,
      })
      .from(staffAudit)
      .leftJoin(actor, eq(actor.id, staffAudit.actorId))
      .leftJoin(
        targetUser,
        and(eq(staffAudit.targetType, "user"), eq(targetUser.id, staffAudit.targetId)),
      )
      .where(where)
      .orderBy(desc(staffAudit.at), desc(staffAudit.id))
      .limit(limit)
      .offset(offset);
    const [counted] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(staffAudit)
      .where(where);

    return adminStaffAuditListSchema.parse({
      total: counted?.total ?? 0,
      rows: rows.map(({ record, actorEmail, targetLabel }) => ({
        id: record.id,
        at: record.at.toISOString(),
        actor: { id: record.actorId, email: actorEmail },
        action: record.action,
        target: { type: record.targetType, id: record.targetId, label: targetLabel },
        before: record.before,
        after: record.after,
        reason: record.reason,
      })),
    });
  }
}
