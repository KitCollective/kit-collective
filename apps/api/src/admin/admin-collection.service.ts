import {
  ADMIN_USER_JERSEY_STATES,
  type AdminCollectorJerseyDrill,
  type AdminCollectorJerseyIndex,
  type AdminCollectorJerseyIndexRow,
  type AdminCollectorJerseyList,
  type AdminCollectorList,
  type AdminCollectorPhotoVariantQuery,
  type AdminCollectorQuery,
  type AdminCollectorUser,
  type AdminConversationDrill,
  type AdminConversationJersey,
  type AdminConversationList,
  type AdminConversationMessages,
  type AdminConversationQuery,
  type AdminPageQuery,
  type AdminReportRow,
  type AdminRoleUpdateRequest,
  type AdminSuspension,
  type AdminUserJerseyQuery,
  adminCollectorJerseyDrillSchema,
  adminCollectorJerseyIndexSchema,
  adminCollectorJerseyListSchema,
  adminCollectorJerseyRowSchema,
  adminCollectorListSchema,
  adminCollectorUserSchema,
  adminConversationDrillSchema,
  adminConversationListSchema,
  adminConversationMessagesSchema,
  type Entitlement,
  type GrantCompRequest,
  type IdentityRoleErrorCode,
  identityRoleErrorSchema,
  JERSEY_VISIBILITIES,
  type JerseyVisibility,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import {
  authEvent,
  catalogLabel,
  club,
  nationalTeam,
  season,
  session,
  user,
  userJersey,
  userJerseyPhoto,
} from "@kit/db";
import { type EntitlementSource, KIT_TYPE_LABELS_DA } from "@kit/domain";
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { recordStaffAction } from "../audit/staff-audit.js";
import { BillingService } from "../billing/billing.service.js";
import { CollectionService, OBJECT_STORE } from "../collection/collection.service.js";
import {
  listConversationsForStaff,
  openConversationForStaff,
  readConversationForStaff,
  type StaffConversationJersey,
} from "../collection/conversation-staff-read.js";
import type { ObjectStoreAdapter } from "../collection/object-store.js";
import { resolveStoredPhotoBytes } from "../collection/photo-variant-resolve.js";
import { declinePendingBudsOfCollector } from "../collection/user-jersey-buds.js";
import { deleteUserJersey } from "../collection/user-jersey-delete.js";
import { visibleToOthers as visibleToOthersWhere } from "../collection/visible-to-others.js";
import { DB } from "../db/db.module.js";
import { NotifyService } from "../notify/notify.service.js";
import { containsPattern } from "./like-pattern.js";

function pickAdminLabel(
  rows: Array<{ locale: string | null; kind: string | null; label: string | null }>,
): string | undefined {
  return (
    rows.find((row) => row.locale === "en" && row.kind === "label")?.label ??
    rows.find((row) => row.locale === "mul" && row.kind === "label")?.label ??
    rows.find((row) => row.locale === "da" && row.kind === "label")?.label ??
    undefined
  );
}

function throwRoleGuardError(code: IdentityRoleErrorCode, message: string): never {
  throw new HttpException(
    {
      statusCode: HttpStatus.CONFLICT,
      ...identityRoleErrorSchema.parse({ code, message }),
    },
    HttpStatus.CONFLICT,
  );
}

function monogramFromEmail(email: string): string {
  const local = email.split("@")[0] ?? email;
  const letters = local.replace(/[^a-zA-Z0-9]/g, "");
  if (letters.length === 0) {
    return "?";
  }
  if (letters.length === 1) {
    return letters.toUpperCase();
  }
  return letters.slice(0, 2).toUpperCase();
}

const hidingStaff = alias(user, "hiding_staff");
const suspendingStaff = alias(user, "suspending_staff");

/** One key per club or national team, so a side is named once however many jerseys carry it. */
const sideKey = (jersey: StaffConversationJersey) =>
  jersey.clubId ? `club:${jersey.clubId}` : `team:${jersey.nationalTeamId ?? ""}`;

@Injectable()
export class AdminCollectionService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(OBJECT_STORE) private readonly objectStore: ObjectStoreAdapter,
    private readonly billingService: BillingService,
    private readonly collectionService: CollectionService,
    private readonly notifyService: NotifyService,
  ) {}

  /**
   * The Collectors list as the shared data table reads it (ticket 43): search by e-mail or handle,
   * a view (all, on a live plan, suspended), a sort either way, the matching total, every Collector,
   * and the matching count in each view.
   */
  async listCollectors(query: AdminCollectorQuery): Promise<AdminCollectorList> {
    const search = query.q ? containsPattern(query.q) : null;
    const onPlan = sql`e.source IS NOT NULL AND (e.expires IS NULL OR e.expires > now())`;
    const suspended = sql`u.suspended_at IS NOT NULL`;
    const planOf = sql`CASE WHEN ${onPlan} THEN e.source::text ELSE 'none' END`;
    const countryOf = sql`COALESCE(u.country_id::text, 'none')`;
    const roleOf = sql`u.role::text`;
    const inView = { all: sql`TRUE`, plan: onPlan, suspended }[query.view];
    const filters = { plan: query.plan, country: query.country, role: query.role };
    const filterOn = { plan: planOf, country: countryOf, role: roleOf };
    type Filter = keyof typeof filters;
    const FILTER_NAMES: readonly Filter[] = ["plan", "country", "role"];
    /** The search and every filter but `except`, ANDed; values within one filter are ORed. */
    const matching = (except?: Filter) =>
      sql.join(
        [
          sql`(${search}::text IS NULL OR u.email ILIKE ${search} OR u.handle ILIKE ${search})`,
          ...FILTER_NAMES.filter((name) => name !== except && filters[name].length > 0).map(
            (name) =>
              sql`${filterOn[name]} IN (${sql.join(
                filters[name].map((value) => sql`${value}`),
                sql`, `,
              )})`,
          ),
        ],
        sql` AND `,
      );
    const from = sql`FROM "user" u LEFT JOIN entitlement e ON e.user_id = u.id`;
    const orderBy = {
      joined: sql`u.created_at`,
      jerseys: sql`jersey_count`,
      email: sql`u.email`,
    }[query.sort];
    const direction = query.direction === "asc" ? sql`ASC` : sql`DESC`;

    const rows = await this.db.execute<{
      id: string;
      email: string;
      role: "user" | "admin";
      created_at: string;
      handle: string;
      plan: EntitlementSource | null;
      suspended: boolean;
      jersey_count: number;
    }>(sql`SELECT u.id, u.email, u.role, u.created_at, u.handle,
              CASE WHEN ${onPlan} THEN e.source ELSE NULL END AS plan,
              ${suspended} AS suspended,
              (SELECT count(*)::int FROM user_jersey j WHERE j.user_id = u.id) AS jersey_count
       ${from} WHERE ${matching()} AND ${inView}
       ORDER BY ${orderBy} ${direction}, u.id ${direction}
       LIMIT ${query.limit} OFFSET ${query.offset}`);
    const counts = await this.db.execute<{ all: number; plan: number; suspended: number }>(
      sql`SELECT count(*)::int AS all,
                 (count(*) FILTER (WHERE ${onPlan}))::int AS plan,
                 (count(*) FILTER (WHERE ${suspended}))::int AS suspended
          ${from} WHERE ${matching()}`,
    );
    const facet = (name: Filter) =>
      this.db.execute<{ value: string; count: number }>(
        sql`SELECT ${filterOn[name]} AS value, count(*)::int AS count
            ${from} WHERE ${matching(name)} AND ${inView}
            GROUP BY 1 ORDER BY (${filterOn[name]} = 'none'), 1`,
      );
    const [planFacet, countryFacet, roleFacet] = await Promise.all([
      facet("plan"),
      facet("country"),
      facet("role"),
    ]);
    const countryIds = countryFacet.rows
      .map((row) => row.value)
      .filter((value) => value !== "none");
    const countryLabels = countryIds.length
      ? await this.db.execute<{ id: string; label: string | null; code: string }>(
          sql`SELECT c.id::text AS id, c.iso3166 AS code,
                (SELECT text FROM catalog_label
                  WHERE entity_type = 'country' AND kind = 'label' AND entity_id = c.id
                  ORDER BY CASE locale WHEN 'en' THEN 0 WHEN 'da' THEN 1 ELSE 2 END
                  LIMIT 1) AS label
              FROM country c
              WHERE c.id::text IN (${sql.join(
                countryIds.map((value) => sql`${value}`),
                sql`, `,
              )})`,
        )
      : { rows: [] };
    const countryOfId = new Map(countryLabels.rows.map((row) => [row.id, row]));
    const [everyone] = await this.db.select({ total: count() }).from(user);
    const views = counts.rows[0] ?? { all: 0, plan: 0, suspended: 0 };
    const facets = {
      plan: planFacet.rows,
      country: countryFacet.rows.map((row) => ({
        value: row.value,
        label: countryOfId.get(row.value)?.label ?? null,
        code: countryOfId.get(row.value)?.code ?? null,
        count: row.count,
      })),
      role: roleFacet.rows,
    };

    return adminCollectorListSchema.parse({
      total: views[query.view],
      totalAll: everyone?.total ?? 0,
      views,
      facets,
      rows: rows.rows.map((row) => ({
        id: row.id,
        email: row.email,
        role: row.role,
        jerseyCount: row.jersey_count,
        createdAt: new Date(row.created_at).toISOString(),
        monogram: monogramFromEmail(row.email),
        handle: row.handle,
        plan: row.plan,
        suspended: row.suspended,
      })),
    });
  }

  async getCollector(userId: string): Promise<AdminCollectorUser> {
    const [row] = await this.db
      .select({
        id: user.id,
        email: user.email,
        role: user.role,
        handle: user.handle,
        createdAt: user.createdAt,
        jerseyCount: count(userJersey.id),
      })
      .from(user)
      .leftJoin(userJersey, eq(userJersey.userId, user.id))
      .where(eq(user.id, userId))
      .groupBy(user.id, user.email, user.role, user.handle, user.createdAt)
      .limit(1);

    if (!row) {
      throw new NotFoundException("User not found");
    }

    const adminCount = await this.countAdmins();
    const entitlement = await this.billingService.getEntitlementForUser(userId);

    return adminCollectorUserSchema.parse({
      id: row.id,
      email: row.email,
      role: row.role,
      jerseyCount: Number(row.jerseyCount),
      adminCount,
      createdAt: row.createdAt.toISOString(),
      monogram: monogramFromEmail(row.email),
      handle: row.handle,
      entitlement,
      suspended: await this.getSuspension(userId),
    });
  }

  async grantComp(actorId: string, userId: string, body: GrantCompRequest): Promise<Entitlement> {
    return this.billingService.grantComp(actorId, userId, body);
  }

  /**
   * A Collector's UserJerseys, newest first. `visibleToOthers` leaves out the ones other
   * Collectors cannot see, as a report drill needs.
   */
  async listCollectorJerseys(
    userId: string,
    page: AdminPageQuery,
    { visibleToOthers = false }: { visibleToOthers?: boolean } = {},
  ): Promise<AdminCollectorJerseyList> {
    await this.assertUserExists(userId);

    const where = visibleToOthers
      ? and(eq(userJersey.userId, userId), visibleToOthersWhere())
      : eq(userJersey.userId, userId);
    const [counted] = await this.db.select({ total: count() }).from(userJersey).where(where);
    const rows = await this.db
      .select({
        id: userJersey.id,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonLabel: season.label,
        type: userJersey.type,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .where(where)
      .orderBy(desc(userJersey.createdAt), desc(userJersey.id))
      .limit(page.limit)
      .offset(page.offset);

    const sideLabels = await this.resolveJerseySideLabels(rows);
    const photoPaths = await this.firstPhotoPathByJersey(
      rows.map((row) => ({ jerseyId: row.id, userId })),
    );

    return adminCollectorJerseyListSchema.parse({
      total: counted?.total ?? 0,
      rows: rows.map((row) => ({
        id: row.id,
        clubLabel: sideLabels.get(row.id) ?? "",
        seasonLabel: row.seasonLabel,
        type: row.type,
        photoPath: photoPaths.get(row.id),
      })),
    });
  }

  /**
   * The Jerseys list as the shared data table reads it (ticket 46): every UserJersey, or one
   * owner's, searched by club or national team, season, handle and e-mail, filtered by Jersey
   * visibility and by Hidden by Staff, sorted by added, club or owner, with a count per filter value.
   */
  async listAllJerseys(query: AdminUserJerseyQuery): Promise<AdminCollectorJerseyIndex> {
    const search = query.q ? containsPattern(query.q) : null;
    const owner = sql`(${query.owner ?? null}::uuid IS NULL OR j.user_id = ${query.owner ?? null}::uuid)`;
    // The side's name as Admin shows it: English, then the default, then Danish.
    const sideLabel = sql`(SELECT l.text FROM catalog_label l
      WHERE l.kind = 'label' AND l.locale IN ('en', 'mul', 'da')
        AND ((l.entity_type = 'club' AND l.entity_id = j.club_id)
          OR (l.entity_type = 'national_team' AND l.entity_id = j.national_team_id))
      ORDER BY CASE l.locale WHEN 'en' THEN 0 WHEN 'mul' THEN 1 ELSE 2 END
      LIMIT 1)`;
    const visibilityOf = sql`CASE WHEN j.private THEN 'private'
      WHEN j.bidding_enabled THEN 'open_for_bids' ELSE 'visible' END`;
    const stateOf = sql`CASE WHEN j.hidden_at IS NULL THEN 'shown' ELSE 'hidden' END`;
    const filters = { visibility: query.visibility, state: query.state };
    const filterOn = { visibility: visibilityOf, state: stateOf };
    type Filter = keyof typeof filters;
    const FILTER_NAMES: readonly Filter[] = ["visibility", "state"];
    /** The owner, the search and every filter but `except`, ANDed; values within one are ORed. */
    const matching = (except?: Filter) =>
      sql.join(
        [
          owner,
          sql`(${search}::text IS NULL OR u.email ILIKE ${search} OR u.handle ILIKE ${search}
            OR s.label ILIKE ${search}
            OR EXISTS (SELECT 1 FROM catalog_label l
              WHERE ((l.entity_type = 'club' AND l.entity_id = j.club_id)
                OR (l.entity_type = 'national_team' AND l.entity_id = j.national_team_id))
                AND l.text ILIKE ${search}))`,
          ...FILTER_NAMES.filter((name) => name !== except && filters[name].length > 0).map(
            (name) =>
              sql`${filterOn[name]} IN (${sql.join(
                filters[name].map((value) => sql`${value}`),
                sql`, `,
              )})`,
          ),
        ],
        sql` AND `,
      );
    const from = sql`FROM user_jersey j
      JOIN "user" u ON u.id = j.user_id
      JOIN season s ON s.id = j.season_id`;
    const orderBy = {
      added: sql`j.created_at`,
      club: sql`side_label`,
      owner: sql`u.handle`,
    }[query.sort];
    const direction = query.direction === "asc" ? sql`ASC` : sql`DESC`;

    const rows = await this.db.execute<{
      id: string;
      user_id: string;
      email: string;
      handle: string;
      role: "user" | "admin";
      side_label: string | null;
      season_label: string;
      type: AdminCollectorJerseyIndexRow["type"];
      visibility: JerseyVisibility;
      hidden: boolean;
      created_at: string;
    }>(sql`SELECT j.id, j.user_id, u.email, u.handle, u.role, ${sideLabel} AS side_label,
              s.label AS season_label, j.type, ${visibilityOf} AS visibility,
              j.hidden_at IS NOT NULL AS hidden, j.created_at
       ${from} WHERE ${matching()}
       ORDER BY ${orderBy} ${direction} NULLS LAST, j.id ${direction}
       LIMIT ${query.limit} OFFSET ${query.offset}`);
    const totals = await this.db.execute<{ total: number; total_all: number }>(
      sql`SELECT (count(*) FILTER (WHERE ${matching()}))::int AS total,
                 count(*)::int AS total_all
          ${from} WHERE ${owner}`,
    );
    const facet = async <Value extends string>(name: Filter, order: readonly Value[]) => {
      const counted = await this.db.execute<{ value: Value; count: number }>(
        sql`SELECT ${filterOn[name]} AS value, count(*)::int AS count
            ${from} WHERE ${matching(name)} GROUP BY 1`,
      );
      return [...counted.rows].sort(
        (left, right) => order.indexOf(left.value) - order.indexOf(right.value),
      );
    };
    const [visibility, state] = await Promise.all([
      facet("visibility", JERSEY_VISIBILITIES),
      facet("state", ADMIN_USER_JERSEY_STATES),
    ]);
    const photoPaths = await this.firstPhotoPathByJersey(
      rows.rows.map((row) => ({ jerseyId: row.id, userId: row.user_id })),
    );

    return adminCollectorJerseyIndexSchema.parse({
      total: totals.rows[0]?.total ?? 0,
      totalAll: totals.rows[0]?.total_all ?? 0,
      facets: { visibility, state },
      rows: rows.rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        userEmail: row.email,
        userHandle: row.handle,
        userRole: row.role,
        clubLabel: row.side_label ?? "",
        seasonLabel: row.season_label,
        type: row.type,
        photoPath: photoPaths.get(row.id),
        visibility: row.visibility,
        hiddenByStaff: row.hidden,
        createdAt: new Date(row.created_at).toISOString(),
      })),
    });
  }

  /**
   * Hides a jersey from other Collectors, or restores it (ADR-0074). The update only matches a
   * jersey in the other state, so a second hide or restore is 409; the record is written in the
   * same transaction. The owner's Jersey visibility is not touched.
   */
  async setHiddenByStaff(
    actorId: string,
    userId: string,
    jerseyId: string,
    hidden: boolean,
    reason: string,
  ): Promise<AdminCollectorJerseyDrill> {
    await this.db.transaction(async (tx) => {
      const [changed] = await tx
        .update(userJersey)
        .set(
          hidden ? { hiddenAt: new Date(), hiddenBy: actorId } : { hiddenAt: null, hiddenBy: null },
        )
        .where(
          and(
            eq(userJersey.id, jerseyId),
            eq(userJersey.userId, userId),
            hidden ? isNull(userJersey.hiddenAt) : isNotNull(userJersey.hiddenAt),
          ),
        )
        .returning({ id: userJersey.id });
      if (!changed) {
        const [current] = await tx
          .select({ hiddenAt: userJersey.hiddenAt })
          .from(userJersey)
          .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)));
        if (!current) {
          throw new NotFoundException("Jersey not found");
        }
        throw new ConflictException(
          hidden ? "This jersey is already hidden." : "This jersey is not hidden.",
        );
      }
      await recordStaffAction(tx, {
        actorId,
        action: hidden ? "user_jersey.hidden" : "user_jersey.restored",
        target: { type: "user_jersey", id: jerseyId },
        before: { hidden: !hidden },
        after: { hidden },
        reason,
      });
    });
    return this.getCollectorJersey(userId, jerseyId);
  }

  async getCollectorJersey(userId: string, jerseyId: string): Promise<AdminCollectorJerseyDrill> {
    const [row] = await this.db
      .select({
        id: userJersey.id,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonLabel: season.label,
        type: userJersey.type,
        size: userJersey.size,
        condition: userJersey.condition,
        hiddenAt: userJersey.hiddenAt,
        hiddenBy: userJersey.hiddenBy,
        hiddenByEmail: hidingStaff.email,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .leftJoin(hidingStaff, eq(hidingStaff.id, userJersey.hiddenBy))
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException("Jersey not found");
    }

    const sideLabels = await this.resolveJerseySideLabels([row]);

    const photoRows = await this.db
      .select({
        id: userJerseyPhoto.id,
        role: userJerseyPhoto.role,
      })
      .from(userJerseyPhoto)
      .where(eq(userJerseyPhoto.userJerseyId, jerseyId))
      .orderBy(asc(userJerseyPhoto.createdAt));

    return adminCollectorJerseyDrillSchema.parse({
      id: row.id,
      clubLabel: sideLabels.get(row.id) ?? "",
      seasonLabel: row.seasonLabel,
      type: row.type,
      size: row.size,
      condition: row.condition,
      hiddenByStaff:
        row.hiddenAt && row.hiddenBy
          ? {
              at: row.hiddenAt.toISOString(),
              by: { id: row.hiddenBy, email: row.hiddenByEmail },
            }
          : null,
      photos: photoRows.map((photo) => ({
        id: photo.id,
        role: photo.role,
        photoPath: `/admin/collectors/${userId}/jerseys/${jerseyId}/photos/${photo.id}?variant=grid`,
      })),
    });
  }

  async getCollectorPhotoBytes(
    userId: string,
    jerseyId: string,
    photoId: string,
    variant?: AdminCollectorPhotoVariantQuery,
  ): Promise<Uint8Array> {
    const [row] = await this.db
      .select({
        objectKey: userJerseyPhoto.objectKey,
        jerseyUserId: userJersey.userId,
        jerseyId: userJersey.id,
      })
      .from(userJerseyPhoto)
      .innerJoin(userJersey, eq(userJerseyPhoto.userJerseyId, userJersey.id))
      .where(
        and(
          eq(userJerseyPhoto.id, photoId),
          eq(userJersey.id, jerseyId),
          eq(userJersey.userId, userId),
        ),
      )
      .limit(1);

    if (!row || !row.objectKey.startsWith(`user/${userId}/`)) {
      throw new NotFoundException("Photo not found");
    }

    const bytes = await resolveStoredPhotoBytes(this.objectStore, row.objectKey, variant, {
      allowReservedVariants: true,
    });
    if (!bytes) {
      throw new NotFoundException("Photo bytes missing");
    }

    return bytes;
  }

  async takeDownJersey(
    actorId: string,
    userId: string,
    jerseyId: string,
    reason: string,
  ): Promise<void> {
    const [jerseyRow] = await this.db
      .select({
        id: userJersey.id,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        seasonLabel: season.label,
        type: userJersey.type,
        ownerEmail: user.email,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .innerJoin(user, eq(userJersey.userId, user.id))
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .limit(1);

    if (!jerseyRow) {
      throw new NotFoundException("Jersey not found");
    }

    // Read before the delete: the mail names a jersey that is gone by the time it is sent.
    const clubLabel = (await this.resolveJerseySideLabels([jerseyRow])).get(jerseyRow.id);

    const declined = await deleteUserJersey(
      this.db,
      this.objectStore,
      { userJerseyId: jerseyId, userId },
      (tx) =>
        recordStaffAction(tx, {
          actorId,
          action: "user_jersey.taken_down",
          target: { type: "user", id: userId },
          before: {
            userJerseyId: jerseyId,
            club: clubLabel ?? null,
            season: jerseyRow.seasonLabel,
            type: jerseyRow.type,
          },
          after: null,
          reason,
        }),
    );

    if (clubLabel) {
      await this.notifyService.trySend({
        kind: "jersey-taken-down",
        to: jerseyRow.ownerEmail,
        data: {
          club: clubLabel,
          meta: `${KIT_TYPE_LABELS_DA[jerseyRow.type]} · ${jerseyRow.seasonLabel}`,
          reason,
        },
      });
    }
    await this.collectionService.tellBiddersJerseyDeleted(declined, userId, jerseyRow);
  }

  async updateUserRole(
    actorUserId: string,
    targetUserId: string,
    body: AdminRoleUpdateRequest,
  ): Promise<AdminCollectorUser> {
    const updated = await this.db.transaction(async (tx) => {
      // Locking every Staff row makes role changes wait for each other, so two demotes cannot
      // both count the other as remaining.
      const admins = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.role, "admin"))
        .orderBy(asc(user.id))
        .for("update");

      const targetIsAdmin = admins.some((admin) => admin.id === targetUserId);
      if (body.role === "user" && targetIsAdmin) {
        if (targetUserId === actorUserId) {
          throwRoleGuardError("SELF_DEMOTE", "You cannot demote your own Staff access.");
        }
        if (admins.length <= 1) {
          throwRoleGuardError(
            "LAST_ADMIN_DEMOTE",
            "At least one Staff access account must remain.",
          );
        }
      }

      const [row] = await tx
        .update(user)
        .set({ role: body.role })
        .where(eq(user.id, targetUserId))
        .returning({
          id: user.id,
          email: user.email,
          role: user.role,
          handle: user.handle,
          createdAt: user.createdAt,
        });
      const before = targetIsAdmin ? "admin" : "user";
      if (row && before !== body.role) {
        await recordStaffAction(tx, {
          actorId: actorUserId,
          action: "staff_access.changed",
          target: { type: "user", id: targetUserId },
          before: { role: before },
          after: { role: body.role },
        });
      }
      return row;
    });

    if (!updated) {
      throw new NotFoundException("User not found");
    }

    const [jerseyCountRow] = await this.db
      .select({ total: count(userJersey.id) })
      .from(userJersey)
      .where(eq(userJersey.userId, targetUserId));

    const adminCount = await this.countAdmins();
    const entitlement = await this.billingService.getEntitlementForUser(targetUserId);

    return adminCollectorUserSchema.parse({
      id: updated.id,
      email: updated.email,
      role: updated.role,
      jerseyCount: Number(jerseyCountRow?.total ?? 0),
      adminCount,
      createdAt: updated.createdAt.toISOString(),
      monogram: monogramFromEmail(updated.email),
      handle: updated.handle,
      entitlement,
      suspended: await this.getSuspension(targetUserId),
    });
  }

  /**
   * Staff suspends a Collector or lifts it (ADR-0074). Suspending ends every Auth session and
   * declines every pending Bud they sent or received, in the same transaction. Nobody suspends themselves, and the last Staff account that is not
   * suspended stays: every Staff row is locked first, so two Staff suspending each other at once
   * cannot both count the other as remaining.
   */
  async setSuspended(
    actorId: string,
    userId: string,
    suspended: boolean,
    reason: string,
  ): Promise<AdminCollectorUser> {
    await this.db.transaction(async (tx) => {
      const admins = await tx
        .select({ id: user.id, suspendedAt: user.suspendedAt })
        .from(user)
        .where(eq(user.role, "admin"))
        .orderBy(asc(user.id))
        .for("update");
      if (suspended) {
        if (userId === actorId) {
          throwRoleGuardError("SELF_SUSPEND", "You cannot suspend your own account.");
        }
        const active = admins.filter((admin) => admin.suspendedAt === null);
        if (active.some((admin) => admin.id === userId) && active.length <= 1) {
          throwRoleGuardError(
            "LAST_ADMIN_SUSPEND",
            "At least one Staff access account must remain.",
          );
        }
      }

      const [changed] = await tx
        .update(user)
        .set(
          suspended
            ? { suspendedAt: new Date(), suspendedBy: actorId, suspendedReason: reason }
            : { suspendedAt: null, suspendedBy: null, suspendedReason: null },
        )
        .where(
          and(
            eq(user.id, userId),
            suspended ? isNull(user.suspendedAt) : isNotNull(user.suspendedAt),
          ),
        )
        .returning({ id: user.id });
      if (!changed) {
        const [current] = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId));
        if (!current) {
          throw new NotFoundException("User not found");
        }
        throw new ConflictException(
          suspended ? "This Collector is already suspended." : "This Collector is not suspended.",
        );
      }

      if (!suspended) {
        await recordStaffAction(tx, {
          actorId,
          action: "user.suspension_lifted",
          target: { type: "user", id: userId },
          before: { suspended: true },
          after: { suspended: false },
          reason,
        });
        return;
      }
      const ended = await tx
        .delete(session)
        .where(eq(session.userId, userId))
        .returning({ id: session.id });
      await tx.insert(authEvent).values({ userId, kind: "staff_revoke" });
      // No mail or push tells the other side: for them the Collector now works as a blocked one.
      const declined = await declinePendingBudsOfCollector(tx, userId);
      await recordStaffAction(tx, {
        actorId,
        action: "user.suspended",
        target: { type: "user", id: userId },
        before: { suspended: false },
        after: { suspended: true, sessionsEnded: ended.length, bidsDeclined: declined.length },
        reason,
      });
    });
    return this.getCollector(userId);
  }

  /** Who suspended the Collector, when and why; null when they are not suspended. */
  async getSuspension(userId: string): Promise<AdminSuspension | null> {
    const [row] = await this.db
      .select({
        at: user.suspendedAt,
        by: user.suspendedBy,
        reason: user.suspendedReason,
        byEmail: suspendingStaff.email,
      })
      .from(user)
      .leftJoin(suspendingStaff, eq(suspendingStaff.id, user.suspendedBy))
      .where(eq(user.id, userId))
      .limit(1);
    if (!row || row.at === null || row.by === null || row.reason === null) {
      return null;
    }
    return { at: row.at.toISOString(), by: { id: row.by, email: row.byEmail }, reason: row.reason };
  }

  private async countAdmins(): Promise<number> {
    const [adminCount] = await this.db
      .select({ total: count(user.id) })
      .from(user)
      .where(eq(user.role, "admin"));
    return Number(adminCount?.total ?? 0);
  }

  private async assertUserExists(userId: string): Promise<void> {
    const [found] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!found) {
      throw new NotFoundException("User not found");
    }
  }

  /** Conversations for Staff, without message text (ticket 32). */
  async listConversations(query: AdminConversationQuery): Promise<AdminConversationList> {
    const list = await listConversationsForStaff(this.db, query);
    const name = await this.conversationJerseyNamer(
      list.rows.flatMap((row) => [row.userJersey, row.latestBid?.userJersey ?? null]),
    );
    return adminConversationListSchema.parse({
      ...list,
      rows: list.rows.map((row) => ({
        ...row,
        userJersey: row.userJersey ? name(row.userJersey) : null,
        latestBid: row.latestBid
          ? { ...row.latestBid, userJersey: name(row.latestBid.userJersey) }
          : null,
      })),
    });
  }

  /** One Conversation for Staff with its Bids and reports; its messages stay closed. */
  async readConversation(conversationId: string): Promise<AdminConversationDrill> {
    const drill = await readConversationForStaff(this.db, conversationId);
    if (!drill) {
      throw new NotFoundException("Conversation not found");
    }
    const name = await this.conversationJerseyNamer(drill.bids.map((bid) => bid.userJersey));
    return adminConversationDrillSchema.parse({
      ...drill,
      bids: drill.bids.map((bid) => ({ ...bid, userJersey: name(bid.userJersey) })),
    });
  }

  /**
   * Opens a reported Conversation's messages (ADR-0075). The audit record is written first, in the
   * same transaction, so a read that cannot be recorded answers nothing.
   */
  async readConversationMessages(
    actorId: string,
    conversationId: string,
    reason: string,
  ): Promise<AdminConversationMessages> {
    const opening = await openConversationForStaff(this.db, conversationId, (tx, facts) =>
      recordStaffAction(tx, {
        actorId,
        action: "conversation.read",
        target: { type: "conversation", id: conversationId },
        before: null,
        after: { reportId: facts.reportId, messageCount: facts.messageCount },
        reason,
      }),
    );
    if (opening.status === "missing") {
      throw new NotFoundException("Conversation not found");
    }
    if (opening.status === "unreported") {
      throw new ForbiddenException(
        "Staff can only read a Conversation that a report names, and no report names this one.",
      );
    }
    return adminConversationMessagesSchema.parse({
      reportId: opening.reportId,
      messages: opening.messages,
    });
  }

  /** Names the club or national team of each jersey a Conversation mentions. */
  private async conversationJerseyNamer(
    jerseys: Array<StaffConversationJersey | null>,
  ): Promise<(jersey: StaffConversationJersey) => AdminConversationJersey> {
    const sides = jerseys
      .filter((jersey): jersey is StaffConversationJersey => jersey !== null)
      .map((jersey) => ({
        id: sideKey(jersey),
        clubId: jersey.clubId,
        nationalTeamId: jersey.nationalTeamId,
      }));
    const labels = await this.resolveJerseySideLabels(sides);
    const owned = new Map<string, string>();
    for (const jersey of jerseys) {
      if (jersey?.id && jersey.ownerId) {
        owned.set(jersey.id, jersey.ownerId);
      }
    }
    const photos = await this.firstPhotoPathByJersey(
      [...owned].map(([jerseyId, userId]) => ({ jerseyId, userId })),
    );
    return (jersey) => ({
      id: jersey.id,
      ownerId: jersey.ownerId,
      clubLabel: labels.get(sideKey(jersey)) ?? "",
      seasonLabel: jersey.seasonLabel,
      type: jersey.type,
      photoPath: jersey.id ? (photos.get(jersey.id) ?? null) : null,
    });
  }

  /**
   * Names the jersey each report was filed from: club or national team, season, type and first
   * photo. A jersey that is gone keeps `row: null`.
   */
  async nameReportJerseys<T extends AdminReportRow>(reports: T[]): Promise<T[]> {
    const ids = [
      ...new Set(
        reports.map((report) => report.userJersey?.id).filter((id): id is string => Boolean(id)),
      ),
    ];
    if (ids.length === 0) {
      return reports;
    }
    const rows = await this.db
      .select({
        id: userJersey.id,
        userId: userJersey.userId,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonLabel: season.label,
        type: userJersey.type,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .where(inArray(userJersey.id, ids));
    const labels = await this.resolveJerseySideLabels(rows);
    const photos = await this.firstPhotoPathByJersey(
      rows.map((row) => ({ jerseyId: row.id, userId: row.userId })),
    );
    const named = new Map(
      rows.map((row) => [
        row.id,
        adminCollectorJerseyRowSchema.parse({
          id: row.id,
          clubLabel: labels.get(row.id) ?? "",
          seasonLabel: row.seasonLabel,
          type: row.type,
          photoPath: photos.get(row.id),
        }),
      ]),
    );
    return reports.map((report) =>
      report.userJersey
        ? {
            ...report,
            userJersey: { id: report.userJersey.id, row: named.get(report.userJersey.id) ?? null },
          }
        : report,
    );
  }

  private async resolveJerseySideLabels(
    rows: Array<{ id: string; clubId: string | null; nationalTeamId: string | null }>,
  ): Promise<Map<string, string>> {
    const clubIds = [
      ...new Set(rows.map((row) => row.clubId).filter((id): id is string => id !== null)),
    ];
    const nationalTeamIds = [
      ...new Set(rows.map((row) => row.nationalTeamId).filter((id): id is string => id !== null)),
    ];
    const [clubLabels, nationalTeamLabels] = await Promise.all([
      this.resolveClubLabels(clubIds),
      this.resolveNationalTeamLabels(nationalTeamIds),
    ]);

    const labels = new Map<string, string>();
    for (const row of rows) {
      const label = row.clubId
        ? clubLabels.get(row.clubId)
        : row.nationalTeamId
          ? nationalTeamLabels.get(row.nationalTeamId)
          : undefined;
      if (label) {
        labels.set(row.id, label);
      }
    }
    return labels;
  }

  private async resolveClubLabels(clubIds: string[]): Promise<Map<string, string>> {
    if (clubIds.length === 0) {
      return new Map();
    }

    const rows = await this.db
      .select({
        clubId: club.id,
        label: catalogLabel.text,
        locale: catalogLabel.locale,
        kind: catalogLabel.kind,
      })
      .from(club)
      .leftJoin(
        catalogLabel,
        and(eq(catalogLabel.entityType, "club"), eq(catalogLabel.entityId, club.id)),
      )
      .where(inArray(club.id, clubIds));

    const labels = new Map<string, string>();

    for (const clubId of clubIds) {
      const clubLabels = rows.filter((row) => row.clubId === clubId && row.label);
      const resolved = pickAdminLabel(clubLabels);

      if (resolved) {
        labels.set(clubId, resolved);
      }
    }

    return labels;
  }

  private async resolveNationalTeamLabels(nationalTeamIds: string[]): Promise<Map<string, string>> {
    if (nationalTeamIds.length === 0) {
      return new Map();
    }

    const rows = await this.db
      .select({
        nationalTeamId: nationalTeam.id,
        label: catalogLabel.text,
        locale: catalogLabel.locale,
        kind: catalogLabel.kind,
      })
      .from(nationalTeam)
      .leftJoin(
        catalogLabel,
        and(
          eq(catalogLabel.entityType, "national_team"),
          eq(catalogLabel.entityId, nationalTeam.id),
        ),
      )
      .where(inArray(nationalTeam.id, nationalTeamIds));

    const labels = new Map<string, string>();

    for (const nationalTeamId of nationalTeamIds) {
      const teamLabels = rows.filter((row) => row.nationalTeamId === nationalTeamId && row.label);
      const resolved = pickAdminLabel(teamLabels);

      if (resolved) {
        labels.set(nationalTeamId, resolved);
      }
    }

    return labels;
  }

  private async firstPhotoPathByJersey(
    jerseyUserPairs: { jerseyId: string; userId: string }[],
  ): Promise<Map<string, string>> {
    const paths = new Map<string, string>();
    if (jerseyUserPairs.length === 0) {
      return paths;
    }

    const jerseyIds = jerseyUserPairs.map((item) => item.jerseyId);
    const userIdByJersey = new Map(jerseyUserPairs.map((item) => [item.jerseyId, item.userId]));

    const photoRows = await this.db
      .select({
        id: userJerseyPhoto.id,
        userJerseyId: userJerseyPhoto.userJerseyId,
      })
      .from(userJerseyPhoto)
      .where(inArray(userJerseyPhoto.userJerseyId, jerseyIds))
      .orderBy(asc(userJerseyPhoto.createdAt));

    for (const row of photoRows) {
      const userId = userIdByJersey.get(row.userJerseyId);
      if (!userId || paths.has(row.userJerseyId)) {
        continue;
      }
      paths.set(
        row.userJerseyId,
        `/admin/collectors/${userId}/jerseys/${row.userJerseyId}/photos/${row.id}?variant=grid`,
      );
    }

    return paths;
  }
}
