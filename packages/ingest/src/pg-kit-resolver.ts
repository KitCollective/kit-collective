import type { Queryable } from "@kit/ingest-core";
import type { KitIdentity } from "./kit-identity.js";
import { slugify } from "./kit-identity.js";
import type { KitResolver } from "./kit-validator.js";

/** KitResolver against Postgres. Keeps small lookup tables in memory per instance. */
export class PgKitResolver implements KitResolver {
  private manufacturerSlugs: Map<string, string | null> | null = null;
  private readonly seasonCache = new Map<string, string | null>();

  constructor(private readonly db: Queryable) {}

  async organizationByFkaTeam(ref: {
    fkaTeamId: string | null;
    fkaTeamSlug: string | null;
  }): Promise<string | null> {
    if (ref.fkaTeamId) {
      const byRef = await this.db.query<{ internal_id: string }>(
        `SELECT internal_id FROM external_ref
         WHERE source = 'fka' AND entity_kind = 'organization' AND external_id = $1`,
        [ref.fkaTeamId],
      );
      if (byRef.rows[0]) {
        return byRef.rows[0].internal_id;
      }
    }
    if (ref.fkaTeamSlug) {
      const bySlug = await this.db.query<{ organization_id: string }>(
        `SELECT organization_id FROM club_profile WHERE fka_team_slug = $1
         UNION SELECT organization_id FROM national_team_profile WHERE fka_team_slug = $1`,
        [ref.fkaTeamSlug],
      );
      if (bySlug.rows.length === 1 && bySlug.rows[0]) {
        return bySlug.rows[0].organization_id;
      }
    }
    return null;
  }

  async seasonByLabel(label: string): Promise<string | null> {
    if (this.seasonCache.has(label)) {
      return this.seasonCache.get(label) ?? null;
    }
    const result = await this.db.query<{ id: string }>(
      "SELECT id FROM canonical_season WHERE label = $1",
      [label],
    );
    const id = result.rows[0]?.id ?? null;
    this.seasonCache.set(label, id);
    return id;
  }

  async competitionByFka(ref: {
    fkaId: string | null;
    slug: string | null;
    name: string;
  }): Promise<string | null> {
    if (ref.fkaId) {
      const byRef = await this.db.query<{ internal_id: string }>(
        `SELECT internal_id FROM external_ref
         WHERE source = 'fka' AND entity_kind = 'competition' AND external_id = $1`,
        [ref.fkaId],
      );
      if (byRef.rows[0]) {
        return byRef.rows[0].internal_id;
      }
    }
    const byMappedName = await this.mappedByName("competition", ref.name);
    if (byMappedName) {
      return byMappedName;
    }
    const byName = await this.db.query<{ id: string }>(
      "SELECT id FROM competition WHERE slug = $1 OR lower(name) = lower($2)",
      [`fka-${ref.slug ?? slugify(ref.name)}`, ref.name],
    );
    return byName.rows.length === 1 && byName.rows[0] ? byName.rows[0].id : null;
  }

  async manufacturerByFka(ref: { fkaId: string | null; name: string }): Promise<string | null> {
    if (ref.fkaId) {
      const byRef = await this.db.query<{ internal_id: string }>(
        `SELECT internal_id FROM external_ref
         WHERE source = 'fka' AND entity_kind = 'manufacturer' AND external_id = $1`,
        [ref.fkaId],
      );
      if (byRef.rows[0]) {
        return byRef.rows[0].internal_id;
      }
    }
    const byMappedName = await this.mappedByName("manufacturer", ref.name);
    if (byMappedName) {
      return byMappedName;
    }
    if (!this.manufacturerSlugs) {
      const labels = await this.db.query<{ entity_id: string; text: string }>(
        `SELECT entity_id, text FROM catalog_label WHERE entity_type = 'manufacturer'`,
      );
      const map = new Map<string, string | null>();
      for (const row of labels.rows) {
        const slug = slugify(row.text);
        const existing = map.get(slug);
        // Two manufacturers with the same name: ambiguous, so no automatic mapping.
        map.set(slug, existing !== undefined && existing !== row.entity_id ? null : row.entity_id);
      }
      this.manufacturerSlugs = map;
    }
    return this.manufacturerSlugs.get(slugify(ref.name)) ?? null;
  }

  /** A mapping Staff stored by name, for a value the source gives no FKA id for (ticket 40). */
  private async mappedByName(
    kind: "competition" | "manufacturer",
    name: string,
  ): Promise<string | null> {
    const result = await this.db.query<{ internal_id: string }>(
      `SELECT internal_id FROM external_ref
       WHERE source = 'fka' AND entity_kind = $1 AND external_id = $2 AND NOT dropped`,
      [kind, mappingNameKey(name)],
    );
    return result.rows[0]?.internal_id ?? null;
  }

  async isDropped(
    kind: "competition" | "manufacturer",
    ref: { fkaId: string | null; name: string },
  ): Promise<boolean> {
    const keys = [mappingNameKey(ref.name), ...(ref.fkaId ? [ref.fkaId] : [])];
    const result = await this.db.query(
      `SELECT 1 FROM external_ref
       WHERE source = 'fka' AND entity_kind = $1 AND external_id = ANY($2::text[]) AND dropped
       LIMIT 1`,
      [kind, keys],
    );
    return result.rows.length > 0;
  }

  async kitByFkaId(fkaKitId: string): Promise<string | null> {
    const result = await this.db.query<{ kit_id: string }>(
      "SELECT kit_id FROM kit_source WHERE source = 'fka' AND external_id = $1",
      [fkaKitId],
    );
    return result.rows[0]?.kit_id ?? null;
  }

  async kitByIdentity(
    organizationId: string,
    seasonId: string,
    identity: KitIdentity,
  ): Promise<{ kitId: string; fkaIds: string[] } | null> {
    const result = await this.db.query<{ id: string; fka_ids: string[] | null }>(
      `SELECT k.id,
              array_remove(array_agg(ks.external_id) FILTER (WHERE ks.source = 'fka'), NULL) AS fka_ids
       FROM kit k
       JOIN organization_season os ON os.id = k.organization_season_id
       LEFT JOIN kit_source ks ON ks.kit_id = k.id
       WHERE os.organization_id = $1 AND os.season_id = $2
         AND k.type = $3 AND k.gk_slot = $4 AND k.variant_slug = $5 AND k.ordinal = $6
       GROUP BY k.id`,
      [
        organizationId,
        seasonId,
        identity.type,
        identity.gkSlot,
        identity.variantSlug,
        identity.ordinal,
      ],
    );
    const row = result.rows[0];
    return row ? { kitId: row.id, fkaIds: row.fka_ids ?? [] } : null;
  }
}

/** The key a mapping is stored under for a value with no FKA id: `name:` and the lower-case name. */
export function mappingNameKey(name: string): string {
  return `name:${name.toLowerCase()}`;
}
