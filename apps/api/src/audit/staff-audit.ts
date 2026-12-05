import {
  type AdminStaffAuditList,
  type AdminStaffAuditQuery,
  adminStaffAuditListSchema,
} from "@kit/api-contract";
import { type Db, staffAudit, user } from "@kit/db";
import type { StaffAuditAction, StaffAuditFields, StaffAuditTargetType } from "@kit/domain";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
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
    const filters = {
      actor: actorId.length > 0 ? inArray(staffAudit.actorId, actorId) : null,
      action: action.length > 0 ? inArray(staffAudit.action, action) : null,
      targetType: targetType.length > 0 ? inArray(staffAudit.targetType, targetType) : null,
    };
    const oneTarget = targetId ? eq(staffAudit.targetId, targetId) : null;
    /** One target and every filter but `except`, ANDed; values within one filter are ORed. */
    const matching = (except?: keyof typeof filters) =>
      and(
        ...[
          oneTarget,
          ...Object.entries(filters).map(([name, filter]) => (name === except ? null : filter)),
        ].filter((filter): filter is SQL => filter !== null),
      );
    const where = matching();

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
    const counted = () => sql<number>`count(*)::int`;
    const [[matched], [everything], actionFacet, targetFacet, actorFacet] = await Promise.all([
      this.db.select({ total: counted() }).from(staffAudit).where(where),
      this.db.select({ total: counted() }).from(staffAudit),
      this.db
        .select({ value: staffAudit.action, count: counted() })
        .from(staffAudit)
        .where(matching("action"))
        .groupBy(staffAudit.action)
        .orderBy(staffAudit.action),
      this.db
        .select({ value: staffAudit.targetType, count: counted() })
        .from(staffAudit)
        .where(matching("targetType"))
        .groupBy(staffAudit.targetType)
        .orderBy(staffAudit.targetType),
      this.db
        .select({ value: staffAudit.actorId, email: actor.email, count: counted() })
        .from(staffAudit)
        .leftJoin(actor, eq(actor.id, staffAudit.actorId))
        .where(matching("actor"))
        .groupBy(staffAudit.actorId, actor.email)
        .orderBy(sql`${actor.email} NULLS LAST`, staffAudit.actorId),
    ]);

    return adminStaffAuditListSchema.parse({
      total: matched?.total ?? 0,
      totalAll: everything?.total ?? 0,
      facets: { action: actionFacet, targetType: targetFacet, actor: actorFacet },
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
