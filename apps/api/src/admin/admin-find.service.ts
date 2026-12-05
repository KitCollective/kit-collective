import {
  ADMIN_FIND_GROUP_SIZE,
  type AdminFindQuery,
  type AdminFindResult,
  adminFindResultSchema,
  type ReportStatus,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import type { KitType } from "@kit/domain";
import { Inject, Injectable } from "@nestjs/common";
import { type SQL, sql } from "drizzle-orm";
import { DB } from "../db/db.module.js";
import { monogramFromLabel } from "./admin-catalog.service.js";
import { containsPattern } from "./like-pattern.js";

/** Marks every statement of Find, so a test can count them. */
const FIND = sql.raw("/* find */");

type LabelledEntity = "club" | "national_team" | "player" | "country";

/** The label an entity shows: English, else language-neutral, as on the catalog lists. */
function shownLabel(entityType: LabelledEntity, entityId: SQL): SQL {
  return sql`(
    select coalesce(
      max(case when shown.locale = 'en' then shown.text end),
      max(case when shown.locale = 'mul' then shown.text end)
    )
    from catalog_label as shown
    where shown.entity_type = ${entityType} and shown.entity_id = ${entityId} and shown.kind = 'label'
  )`;
}

/** True when any label or alias of the entity matches, the ones it does not show included. */
function anyLabelMatches(entityType: LabelledEntity, entityId: SQL, pattern: string): SQL {
  return sql`${entityId} in (
    select matching.entity_id from catalog_label as matching
    where matching.entity_type = ${entityType} and matching.text ilike ${pattern}
  )`;
}

/** The side of a jersey or a kit: its Club, else its national team. */
function sideLabel(row: string): SQL {
  const alias = sql.raw(row);
  return sql`coalesce(
    ${shownLabel("club", sql`${alias}.club_id`)},
    ${shownLabel("national_team", sql`${alias}.national_team_id`)}
  )`;
}

/**
 * Every word of the term matches the side, the season or the type (and the variant, given): a
 * jersey or kit is named by all of them at once ("liverpool 2005 home").
 */
function everyWordMatches(term: string, row: string, extra: SQL[] = []): SQL {
  const alias = sql.raw(row);
  const words = term.split(/\s+/).filter((word) => word.length > 0);
  return sql.join(
    words.map((word) => {
      const pattern = containsPattern(word);
      return sql`(${sql.join(
        [
          anyLabelMatches("club", sql`${alias}.club_id`, pattern),
          anyLabelMatches("national_team", sql`${alias}.national_team_id`, pattern),
          sql`s.label ilike ${pattern}`,
          sql`${alias}.type::text ilike ${pattern}`,
          ...extra.map((column) => sql`${column} ilike ${pattern}`),
        ],
        sql` or `,
      )})`;
    }),
    sql` and `,
  );
}

/** The country's name and ISO 3166 code, for its flag. */
function countryColumns(countryId: SQL): SQL {
  return sql`${shownLabel("country", countryId)} as country_label,
    (select c.iso3166 from country as c where c.id = ${countryId}) as country_code`;
}

/** A field the contract leaves out when it is empty. */
function present<Value>(value: Value | null): Value | undefined {
  return value ?? undefined;
}

function jerseyPhotoPath(userId: string | null, jerseyId: string | null, photoId: string | null) {
  return userId && jerseyId && photoId
    ? `/admin/collectors/${userId}/jerseys/${jerseyId}/photos/${photoId}?variant=grid`
    : undefined;
}

/** The first photo of a jersey, as the Jerseys list shows it. */
function firstPhotoId(jerseyId: SQL): SQL {
  return sql`(
    select photo.id from user_jersey_photo as photo
    where photo.user_jersey_id = ${jerseyId}
    order by photo.created_at, photo.id
    limit 1
  )`;
}

/**
 * Find (⌘K, ticket 51): every record group in one call, at most five each, in one statement per
 * group whatever the term matches. Reading writes no audit record.
 */
@Injectable()
export class AdminFindService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async find({ q }: AdminFindQuery): Promise<AdminFindResult> {
    const [collectors, jerseys, reports, teams, kits, players] = await Promise.all([
      this.collectors(q),
      this.jerseys(q),
      this.reports(q),
      this.teams(q),
      this.kits(q),
      this.players(q),
    ]);
    return adminFindResultSchema.parse({ collectors, jerseys, reports, teams, kits, players });
  }

  private async collectors(q: string) {
    const pattern = containsPattern(q);
    const { rows } = await this.db.execute<{
      id: string;
      handle: string;
      email: string;
      role: "user" | "admin";
    }>(sql`${FIND} select u.id, u.handle, u.email, u.role from "user" as u
      where u.handle ilike ${pattern} or u.email ilike ${pattern}
      order by u.handle, u.id
      limit ${ADMIN_FIND_GROUP_SIZE}`);
    return rows.map((row) => ({
      id: row.id,
      handle: row.handle,
      email: row.email,
      role: row.role,
    }));
  }

  private async jerseys(q: string) {
    const { rows } = await this.db.execute<{
      id: string;
      user_id: string;
      side_label: string | null;
      season_label: string;
      type: KitType;
      photo_id: string | null;
    }>(sql`${FIND} select j.id, j.user_id, ${sideLabel("j")} as side_label,
        s.label as season_label, j.type, ${firstPhotoId(sql`j.id`)} as photo_id
      from user_jersey as j
      inner join season as s on s.id = j.season_id
      where ${everyWordMatches(q, "j")}
      order by j.created_at desc, j.id desc
      limit ${ADMIN_FIND_GROUP_SIZE}`);
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      sideLabel: row.side_label ?? "",
      seasonLabel: row.season_label,
      type: row.type,
      photoPath: jerseyPhotoPath(row.user_id, row.id, row.photo_id),
    }));
  }

  private async reports(q: string) {
    const pattern = containsPattern(q);
    const { rows } = await this.db.execute<{
      id: string;
      status: ReportStatus;
      reason: string | null;
      peer_id: string;
      peer_handle: string | null;
      jersey_id: string | null;
      jersey_user_id: string | null;
      photo_id: string | null;
    }>(sql`${FIND} select r.id, r.status, r.reason, r.peer_id, peer.handle as peer_handle,
        jersey.id as jersey_id, jersey.user_id as jersey_user_id,
        ${firstPhotoId(sql`jersey.id`)} as photo_id
      from moderation_report as r
      left join "user" as peer on peer.id = r.peer_id
      left join user_jersey as jersey on jersey.id = r.user_jersey_id
      where r.reason ilike ${pattern} or peer.handle ilike ${pattern} or peer.email ilike ${pattern}
      order by r.created_at desc, r.id desc
      limit ${ADMIN_FIND_GROUP_SIZE}`);
    return rows.map((row) => ({
      id: row.id,
      status: row.status,
      reason: row.reason,
      reported: { id: row.peer_id, handle: row.peer_handle },
      photoPath: jerseyPhotoPath(row.jersey_user_id, row.jersey_id, row.photo_id),
    }));
  }

  private async teams(q: string) {
    const pattern = containsPattern(q);
    const { rows } = await this.db.execute<{
      id: string;
      entity_type: "club" | "national_team";
      label: string;
      has_mark: boolean;
      country_label: string | null;
      country_code: string | null;
    }>(sql`${FIND} select team.id, team.entity_type, team.label,
        exists (
          select 1 from catalog_mark as mark
          where mark.entity_type::text = team.entity_type and mark.entity_id = team.id
        ) as has_mark,
        ${countryColumns(sql`team.country_id`)}
      from (
        select c.id, 'club' as entity_type, ${shownLabel("club", sql`c.id`)} as label, c.country_id
        from club as c where ${anyLabelMatches("club", sql`c.id`, pattern)}
        union all
        select n.id, 'national_team', ${shownLabel("national_team", sql`n.id`)}, n.country_id
        from national_team as n where ${anyLabelMatches("national_team", sql`n.id`, pattern)}
      ) as team
      where team.label <> ''
      order by team.label, team.id
      limit ${ADMIN_FIND_GROUP_SIZE}`);
    return rows.map((row) => ({
      id: row.id,
      entityType: row.entity_type,
      label: row.label,
      monogram: monogramFromLabel(row.label),
      markPath: row.has_mark
        ? `/admin/catalog/${row.entity_type === "club" ? "clubs" : "national-teams"}/${row.id}/mark`
        : undefined,
      countryLabel: present(row.country_label),
      countryCode: present(row.country_code),
    }));
  }

  private async kits(q: string) {
    const { rows } = await this.db.execute<{
      id: string;
      side_label: string | null;
      season_label: string;
      type: KitType;
      variant: string | null;
      has_photo: boolean;
    }>(sql`${FIND} select k.id, ${sideLabel("k")} as side_label, s.label as season_label,
        k.type, k.variant,
        exists (select 1 from kit_photo as photo where photo.kit_id = k.id) as has_photo
      from kit as k
      inner join season as s on s.id = k.season_id
      where ${everyWordMatches(q, "k", [sql`k.variant`])}
      order by s.starts_on desc, side_label, k.type::text, k.id
      limit ${ADMIN_FIND_GROUP_SIZE}`);
    return rows.map((row) => ({
      id: row.id,
      sideLabel: row.side_label ?? "",
      seasonLabel: row.season_label,
      type: row.type,
      variant: present(row.variant),
      photoPath: row.has_photo ? `/admin/catalog/kits/${row.id}/photo` : undefined,
    }));
  }

  private async players(q: string) {
    const pattern = containsPattern(q);
    const { rows } = await this.db.execute<{
      id: string;
      label: string;
      has_photo: boolean;
      country_label: string | null;
      country_code: string | null;
    }>(sql`${FIND} select listed.id, listed.label,
        exists (select 1 from player_photo as photo where photo.player_id = listed.id) as has_photo,
        ${countryColumns(sql`listed.country_id`)}
      from (
        select p.id, ${shownLabel("player", sql`p.id`)} as label, p.primary_country_id as country_id
        from player as p where ${anyLabelMatches("player", sql`p.id`, pattern)}
      ) as listed
      where listed.label <> ''
      order by listed.label, listed.id
      limit ${ADMIN_FIND_GROUP_SIZE}`);
    return rows.map((row) => ({
      id: row.id,
      label: row.label,
      monogram: monogramFromLabel(row.label),
      photoPath: row.has_photo ? `/admin/catalog/players/${row.id}/photo` : undefined,
      countryLabel: present(row.country_label),
      countryCode: present(row.country_code),
    }));
  }
}
