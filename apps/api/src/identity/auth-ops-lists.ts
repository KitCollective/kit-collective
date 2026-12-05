import {
  type AdminAuthEvents,
  type AdminDetectionQuery,
  type AdminSignInQuery,
  type AuthSecurityDetections,
  adminAuthEventsSchema,
  authSecurityDetectionsSchema,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { type SQL, sql } from "drizzle-orm";
import { containsPattern } from "../admin/like-pattern.js";
import { recordStaffAction } from "../audit/staff-audit.js";
import { deviceOf, maskAddress } from "./sign-in-view.js";

const iso = (value: string | Date) => new Date(value).toISOString();

/** The search and every filter but `except`, ANDed; values within one filter are ORed. */
function matching<Filter extends string>(
  search: SQL,
  filters: Record<Filter, { on: SQL; values: readonly string[] }>,
  except?: Filter,
): SQL {
  const parts = [search];
  for (const [name, filter] of Object.entries<{ on: SQL; values: readonly string[] }>(filters)) {
    if (name !== except && filter.values.length > 0) {
      parts.push(
        sql`${filter.on} IN (${sql.join(
          filter.values.map((value) => sql`${value}`),
          sql`, `,
        )})`,
      );
    }
  }
  return sql.join(parts, sql` AND `);
}

const userOf = (row: { user_id: string | null; handle: string | null; email: string | null }) =>
  row.user_id && row.handle !== null && row.email
    ? { id: row.user_id, handle: row.handle, email: row.email }
    : null;

/** Sign-ins: every Auth event with who, method, device and a masked address (ticket 49). */
export async function listSignIns(db: Db, query: AdminSignInQuery): Promise<AdminAuthEvents> {
  const pattern = query.q ? containsPattern(query.q) : null;
  const search = sql`(${pattern}::text IS NULL OR u.email ILIKE ${pattern} OR u.handle ILIKE ${pattern})`;
  const filters = {
    event: { on: sql`a.kind::text`, values: query.event },
    method: { on: sql`COALESCE(a.provider::text, 'none')`, values: query.method },
  };
  const from = sql`FROM auth_event a LEFT JOIN "user" u ON u.id = a.user_id`;
  const direction = query.direction === "asc" ? sql`ASC` : sql`DESC`;
  const orderBy =
    query.sort === "who"
      ? sql`u.handle ${direction} NULLS LAST, a.created_at ${direction}`
      : sql`a.created_at ${direction}`;

  const rows = await db.execute<{
    id: string;
    kind: AdminAuthEvents["rows"][number]["kind"];
    user_id: string | null;
    handle: string | null;
    email: string | null;
    provider: AdminAuthEvents["rows"][number]["provider"];
    ip_address: string | null;
    user_agent: string | null;
    created_at: string;
  }>(sql`SELECT a.id, a.kind, a.user_id, u.handle, u.email, a.provider, a.ip_address,
                a.user_agent, a.created_at
         ${from} WHERE ${matching(search, filters)}
         ORDER BY ${orderBy}, a.id ${direction}
         LIMIT ${query.limit} OFFSET ${query.offset}`);
  const counted = (where: SQL) =>
    db.execute<{ count: number }>(sql`SELECT count(*)::int AS count ${from} WHERE ${where}`);
  const facet = (name: keyof typeof filters) =>
    db.execute<{ value: string; count: number }>(
      sql`SELECT ${filters[name].on} AS value, count(*)::int AS count
          ${from} WHERE ${matching(search, filters, name)}
          GROUP BY 1 ORDER BY (${filters[name].on} = 'none'), 1`,
    );
  const [total, unfiltered, event, method] = await Promise.all([
    counted(matching(search, filters)),
    counted(sql`TRUE`),
    facet("event"),
    facet("method"),
  ]);

  return adminAuthEventsSchema.parse({
    total: total.rows[0]?.count ?? 0,
    unfilteredTotal: unfiltered.rows[0]?.count ?? 0,
    facets: { event: event.rows, method: method.rows },
    rows: rows.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      userId: row.user_id,
      user: userOf(row),
      provider: row.provider,
      device: deviceOf(row.user_agent),
      address: maskAddress(row.ip_address),
      createdAt: iso(row.created_at),
    })),
  });
}

/** Most severe first; a detection without a severity ranks below low. */
const SEVERITY_RANK = sql`CASE d.severity WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END`;
const STATE = sql`CASE WHEN d.reviewed_at IS NULL THEN 'open' ELSE 'reviewed' END`;

/** Detections: the stored Auth security detections with severity and state (ticket 49). */
export async function listDetections(
  db: Db,
  query: AdminDetectionQuery,
): Promise<AuthSecurityDetections> {
  const pattern = query.q ? containsPattern(query.q) : null;
  const search = sql`(${pattern}::text IS NULL OR d.kind ILIKE ${pattern} OR d.summary ILIKE ${pattern}
                      OR u.email ILIKE ${pattern} OR u.handle ILIKE ${pattern})`;
  const filters = {
    severity: { on: sql`COALESCE(d.severity, 'none')`, values: query.severity },
    state: { on: STATE, values: query.state },
  };
  const from = sql`FROM auth_security_detection d LEFT JOIN "user" u ON u.id = d.user_id`;
  const direction = query.direction === "asc" ? sql`ASC` : sql`DESC`;
  const orderBy =
    query.sort === "severity"
      ? sql`${SEVERITY_RANK} ${direction}, d.detected_at ${direction}`
      : sql`d.detected_at ${direction}`;

  const rows = await db.execute<{
    id: string;
    kind: string;
    user_id: string | null;
    handle: string | null;
    email: string | null;
    summary: string;
    severity: AuthSecurityDetections["rows"][number]["severity"];
    reviewed_at: string | null;
    detected_at: string;
  }>(sql`SELECT d.id, d.kind, d.user_id, u.handle, u.email, d.summary, d.severity,
                d.reviewed_at, d.detected_at
         ${from} WHERE ${matching(search, filters)}
         ORDER BY ${orderBy}, d.id ${direction}
         LIMIT ${query.limit} OFFSET ${query.offset}`);
  const counted = (where: SQL) =>
    db.execute<{ count: number }>(sql`SELECT count(*)::int AS count ${from} WHERE ${where}`);
  const [total, unfiltered, severity, state] = await Promise.all([
    counted(matching(search, filters)),
    counted(sql`TRUE`),
    db.execute<{ value: string; count: number }>(
      sql`SELECT ${filters.severity.on} AS value, count(*)::int AS count
          ${from} WHERE ${matching(search, filters, "severity")}
          GROUP BY 1, ${SEVERITY_RANK} ORDER BY ${SEVERITY_RANK} DESC`,
    ),
    db.execute<{ value: string; count: number }>(
      sql`SELECT ${STATE} AS value, count(*)::int AS count
          ${from} WHERE ${matching(search, filters, "state")}
          GROUP BY 1 ORDER BY 1`,
    ),
  ]);

  return authSecurityDetectionsSchema.parse({
    total: total.rows[0]?.count ?? 0,
    unfilteredTotal: unfiltered.rows[0]?.count ?? 0,
    facets: { severity: severity.rows, state: state.rows },
    rows: rows.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      userId: row.user_id,
      user: userOf(row),
      summary: row.summary,
      severity: row.severity,
      state: row.reviewed_at === null ? "open" : "reviewed",
      reviewedAt: row.reviewed_at === null ? null : iso(row.reviewed_at),
      detectedAt: iso(row.detected_at),
    })),
  });
}

/**
 * Staff marks an open detection reviewed. The detection and its audit record are written together;
 * a detection already reviewed is refused, also when two reviews arrive at once.
 */
export async function reviewDetection(
  db: Db,
  actorId: string,
  detectionId: string,
  reason: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const reviewed = await tx.execute<{ id: string }>(
      sql`UPDATE auth_security_detection
          SET reviewed_at = now(), reviewed_by = ${actorId}, updated_at = now()
          WHERE id = ${detectionId} AND reviewed_at IS NULL
          RETURNING id`,
    );
    if (reviewed.rows.length === 0) {
      const found = await tx.execute<{ id: string }>(
        sql`SELECT id FROM auth_security_detection WHERE id = ${detectionId}`,
      );
      if (found.rows.length === 0) {
        throw new NotFoundException("Detection not found");
      }
      throw new ConflictException("This detection is already reviewed.");
    }
    await recordStaffAction(tx, {
      actorId,
      action: "auth_detection.reviewed",
      target: { type: "auth_detection", id: detectionId },
      before: { state: "open" },
      after: { state: "reviewed" },
      reason,
    });
  });
}
