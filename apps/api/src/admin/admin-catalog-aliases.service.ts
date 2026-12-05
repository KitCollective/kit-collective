import { type AdminCatalogAliasList, adminCatalogAliasListSchema } from "@kit/api-contract";
import { catalogLabel, club, type Db, staffAudit, user } from "@kit/db";
import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { recordStaffAction } from "../audit/staff-audit.js";
import { DB } from "../db/db.module.js";

/**
 * A team's aliases on its page, and who applied the proposal that added one (ticket 48). An alias
 * added in Admin can be removed there, with a reason; a seeded one comes back with the next seed run.
 */
@Injectable()
export class AdminCatalogAliasesService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async listClubAliases(clubId: string): Promise<AdminCatalogAliasList> {
    const [found] = await this.db.select({ id: club.id }).from(club).where(eq(club.id, clubId));
    if (!found) {
      throw new NotFoundException("Club not found");
    }
    const aliases = await this.db
      .select()
      .from(catalogLabel)
      .where(
        and(
          eq(catalogLabel.entityType, "club"),
          eq(catalogLabel.entityId, clubId),
          eq(catalogLabel.kind, "alias"),
        ),
      )
      .orderBy(asc(catalogLabel.text), asc(catalogLabel.id));
    const appliedBy = await this.appliers(clubId);
    return adminCatalogAliasListSchema.parse({
      rows: aliases.map((alias) => ({
        id: alias.id,
        text: alias.text,
        locale: alias.locale,
        source: alias.source,
        createdAt: alias.createdAt.toISOString(),
        appliedBy: (alias.source === "admin" && appliedBy.get(alias.text)) || null,
      })),
    });
  }

  async removeClubAlias(
    actorId: string,
    clubId: string,
    aliasId: string,
    reason: string,
  ): Promise<AdminCatalogAliasList> {
    await this.db.transaction(async (tx) => {
      const [alias] = await tx
        .select()
        .from(catalogLabel)
        .where(
          and(
            eq(catalogLabel.id, aliasId),
            eq(catalogLabel.entityType, "club"),
            eq(catalogLabel.entityId, clubId),
            eq(catalogLabel.kind, "alias"),
          ),
        )
        .for("update");
      if (!alias) {
        throw new NotFoundException("Alias not found");
      }
      if (alias.source !== "admin") {
        throw new ConflictException(
          "Only an alias added in Admin can be removed here. A seeded alias returns with the next seed run.",
        );
      }
      await tx.delete(catalogLabel).where(eq(catalogLabel.id, alias.id));
      await recordStaffAction(tx, {
        actorId,
        action: "catalog_alias.removed",
        target: { type: "club", id: clubId },
        before: { aliasText: alias.text, locale: alias.locale },
        after: null,
        reason,
      });
    });
    return this.listClubAliases(clubId);
  }

  /** The Staff member who last applied each alias text to the club, from the audit log. */
  private async appliers(clubId: string) {
    const records = await this.db
      .select({
        text: sql<string>`${staffAudit.after}->>'aliasText'`,
        at: staffAudit.at,
        id: staffAudit.actorId,
        handle: user.handle,
        email: user.email,
      })
      .from(staffAudit)
      .leftJoin(user, eq(user.id, staffAudit.actorId))
      .where(
        and(
          eq(staffAudit.action, "vision_improve.applied"),
          sql`${staffAudit.after}->>'aliasEntityType' = 'club'`,
          sql`${staffAudit.after}->>'aliasEntityId' = ${clubId}`,
        ),
      )
      .orderBy(desc(staffAudit.at), desc(staffAudit.id));
    const latest = new Map<
      string,
      { id: string; handle: string | null; email: string | null; at: string }
    >();
    for (const record of records) {
      if (!latest.has(record.text)) {
        latest.set(record.text, {
          id: record.id,
          handle: record.handle,
          email: record.email,
          at: record.at.toISOString(),
        });
      }
    }
    return latest;
  }
}
