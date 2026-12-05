import type { Queryable } from "@kit/ingest-core";
import type { FkaUrlFacts } from "./fka-url.js";

/** Registers one URL in source_url (idempotent). Returns the id. */
export async function upsertSourceUrl(
  db: Queryable,
  facts: FkaUrlFacts,
  importId: string | null = null,
): Promise<string> {
  const status = facts.ignoreReason ? "ignored" : "new";
  const result = await db.query<{ id: string }>(
    `INSERT INTO source_url
       (source, external_id, url, slug, slug_stem, slug_team, slug_season_raw, slug_remainder,
        item_kind, kit_type_hint, variant_hint, status, ignore_reason, first_import_id)
     VALUES ('fka',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (source, external_id) DO UPDATE SET
       last_seen_in_sitemap_at = now(), updated_at = now()
     RETURNING id`,
    [
      facts.externalId,
      facts.url,
      facts.slug,
      facts.slugStem,
      facts.slugTeam,
      facts.slugSeasonRaw,
      facts.slugRemainder,
      facts.itemKind,
      facts.kitType,
      facts.variant,
      status,
      facts.ignoreReason,
      importId,
    ],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new Error(`source_url upsert for ${facts.url} returned no id`);
  }
  return id;
}
