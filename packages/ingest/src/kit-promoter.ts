import type { Queryable } from "@kit/ingest-core";
import type { FkaKitCandidate } from "./fka-kit-parser.js";
import { slugify } from "./kit-identity.js";
import type { ResolvedKit, ValidationFinding } from "./kit-validator.js";
import { upsertSourceUrlMatch } from "./source-url-match.js";

export type PromoteInput = {
  candidate: FkaKitCandidate;
  resolved: ResolvedKit;
  sourceUrlId: string;
  rawPageId: string | null;
};

export type PromoteResult = {
  kitId: string;
  created: boolean;
  organizationSeasonId: string;
  /** Conflicts with values from other sources (not overwritten). */
  conflicts: ValidationFinding[];
};

type KitRow = {
  id: string;
  type: string;
  variant: string | null;
  manufacturer_id: string | null;
  sponsor_name: string | null;
  primary_color_hex: string | null;
  secondary_color_hex: string | null;
  design: string | null;
  color_names: string | null;
  competition: string | null;
  released_on: string | null;
  description: string | null;
  organization_season_id: string | null;
  gk_slot: number;
  variant_slug: string;
  ordinal: number;
};

const MERGED_FIELDS = [
  "manufacturer_id",
  "sponsor_name",
  "primary_color_hex",
  "secondary_color_hex",
  "design",
  "color_names",
  "competition",
  "released_on",
  "description",
] as const;

type MergedField = (typeof MERGED_FIELDS)[number];

function candidateValues(input: PromoteInput): Record<MergedField, string | null> {
  const { candidate, resolved } = input;
  return {
    manufacturer_id: resolved.manufacturerId,
    sponsor_name: candidate.sponsorName,
    primary_color_hex: candidate.primaryColorHex,
    secondary_color_hex: candidate.secondaryColorHex,
    design: candidate.design,
    color_names: candidate.colorNames,
    competition:
      candidate.competitions.length > 0
        ? candidate.competitions.map((c) => c.name).join(", ")
        : null,
    released_on: candidate.releasedOn,
    description: candidate.description,
  };
}

/** Finds (or creates) the legacy season row that kit.season_id still requires. */
async function legacySeasonId(
  db: Queryable,
  organizationId: string,
  seasonId: string,
): Promise<string> {
  const fromTeam = await db.query<{ id: string }>(
    `SELECT s.id FROM team_season ts JOIN season s ON s.id = ts.season_id
     WHERE ts.club_id = $1 AND s.canonical_season_id = $2
     ORDER BY s.created_at LIMIT 1`,
    [organizationId, seasonId],
  );
  if (fromTeam.rows[0]) {
    return fromTeam.rows[0].id;
  }
  const leagueless = await db.query<{ id: string }>(
    `SELECT id FROM season WHERE canonical_season_id = $1 AND league_id IS NULL
     ORDER BY created_at LIMIT 1`,
    [seasonId],
  );
  if (leagueless.rows[0]) {
    return leagueless.rows[0].id;
  }
  const inserted = await db.query<{ id: string }>(
    `INSERT INTO season (label, starts_on, ends_on, calendar_kind, canonical_season_id)
     SELECT label, starts_on, ends_on, calendar_kind, id FROM canonical_season WHERE id = $1
     RETURNING id`,
    [seasonId],
  );
  const id = inserted.rows[0]?.id;
  if (!id) {
    throw new Error(`canonical_season ${seasonId} not found`);
  }
  return id;
}

/**
 * KitPromoter — writes one validated page into master data. Must be called inside a transaction
 * (ParseWorker opens one per page), so that either everything lands — organization season, kit,
 * images, competitions, sponsor, kit_source and URL mapping — or nothing does.
 *
 * If the kit has data from a source other than FKA, only empty fields are filled in; differing values
 * are not overwritten but returned as conflicts.
 */
export async function promoteKit(db: Queryable, input: PromoteInput): Promise<PromoteResult> {
  const { candidate, resolved } = input;
  const conflicts: ValidationFinding[] = [];

  const orgSeason = await db.query<{ id: string }>(
    `INSERT INTO organization_season (organization_id, season_id) VALUES ($1, $2)
     ON CONFLICT (organization_id, season_id) DO UPDATE SET organization_id = EXCLUDED.organization_id
     RETURNING id`,
    [resolved.organizationId, resolved.seasonId],
  );
  const organizationSeasonId = orgSeason.rows[0]?.id;
  if (!organizationSeasonId) {
    throw new Error("organization_season upsert returned no id");
  }
  const org = await db.query<{ kind: "club" | "national_team" }>(
    "SELECT kind FROM organization WHERE id = $1",
    [resolved.organizationId],
  );
  const kind = org.rows[0]?.kind;
  if (!kind) {
    throw new Error(`organization ${resolved.organizationId} not found`);
  }

  const values = candidateValues(input);
  let kitId: string;
  let created = false;

  if (resolved.existingKitId) {
    kitId = resolved.existingKitId;
    const existing = await db.query<KitRow>(
      `SELECT id, type, variant, manufacturer_id, sponsor_name, primary_color_hex, secondary_color_hex,
              design, color_names, competition, released_on::text AS released_on, description,
              organization_season_id, gk_slot, variant_slug, ordinal
       FROM kit WHERE id = $1 FOR UPDATE`,
      [kitId],
    );
    const row = existing.rows[0];
    if (!row) {
      throw new Error(`kit ${kitId} disappeared during promotion`);
    }
    const sources = await db.query<{ source: string }>(
      "SELECT DISTINCT source FROM kit_source WHERE kit_id = $1",
      [kitId],
    );
    const otherSources = sources.rows.map((r) => r.source).filter((source) => source !== "fka");
    const sets: string[] = [];
    const params: unknown[] = [kitId];
    for (const field of MERGED_FIELDS) {
      const incoming = values[field];
      const current = row[field];
      if (incoming === null || incoming === current) {
        continue;
      }
      if (current === null || otherSources.length === 0) {
        params.push(incoming);
        sets.push(`${field} = $${params.length}`);
      } else {
        conflicts.push({
          code: "conflict",
          severity: "warning",
          field,
          message: `Existing ${field} differs from FKA; kept existing value`,
          details: { existing: current, incoming, otherSources },
        });
      }
    }
    const identityDiffers =
      row.organization_season_id !== organizationSeasonId ||
      row.type !== resolved.identity.type ||
      row.gk_slot !== resolved.identity.gkSlot ||
      row.variant_slug !== resolved.identity.variantSlug ||
      row.ordinal !== resolved.identity.ordinal;
    if (identityDiffers) {
      if (row.organization_season_id === null || otherSources.length === 0) {
        params.push(
          organizationSeasonId,
          resolved.identity.type,
          resolved.identity.gkSlot,
          resolved.identity.variantSlug,
          resolved.identity.ordinal,
        );
        const n = params.length;
        sets.push(
          `organization_season_id = $${n - 4}`,
          `type = $${n - 3}`,
          `gk_slot = $${n - 2}`,
          `variant_slug = $${n - 1}`,
          `ordinal = $${n}`,
        );
      } else {
        conflicts.push({
          code: "conflict",
          severity: "warning",
          field: "identity",
          message: "Existing kit identity differs from FKA; kept existing identity",
          details: {
            existing: {
              type: row.type,
              gkSlot: row.gk_slot,
              variantSlug: row.variant_slug,
              ordinal: row.ordinal,
            },
            incoming: resolved.identity,
          },
        });
      }
    }
    if (sets.length > 0) {
      await db.query(`UPDATE kit SET ${sets.join(", ")} WHERE id = $1`, params);
    }
  } else {
    const seasonRowId = await legacySeasonId(db, resolved.organizationId, resolved.seasonId);
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO kit (club_id, national_team_id, season_id, type, variant, manufacturer_id, sponsor_name,
                        primary_color_hex, secondary_color_hex, design, color_names, competition,
                        released_on, description, organization_season_id, gk_slot, variant_slug, ordinal)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING id`,
      [
        kind === "club" ? resolved.organizationId : null,
        kind === "national_team" ? resolved.organizationId : null,
        seasonRowId,
        resolved.identity.type,
        candidate.variant,
        values.manufacturer_id,
        values.sponsor_name,
        values.primary_color_hex,
        values.secondary_color_hex,
        values.design,
        values.color_names,
        values.competition,
        values.released_on,
        values.description,
        organizationSeasonId,
        resolved.identity.gkSlot,
        resolved.identity.variantSlug,
        resolved.identity.ordinal,
      ],
    );
    const id = inserted.rows[0]?.id;
    if (!id) {
      throw new Error("kit insert returned no id");
    }
    kitId = id;
    created = true;
  }

  // Images: URL rows without a file; the ingest.image step fetches them into R2 and fills object_key.
  // Rights stay 'unresolved' / 'admin_only' until they are settled.
  if (candidate.imageUrl) {
    await db.query(
      `INSERT INTO kit_image (kit_id, role, sort_order, source_image_url, source_url_id)
       VALUES ($1, 'primary', 0, $2, $3) ON CONFLICT DO NOTHING`,
      [kitId, candidate.imageUrl, input.sourceUrlId],
    );
  }
  for (const [index, url] of candidate.extraImageUrls.entries()) {
    await db.query(
      `INSERT INTO kit_image (kit_id, role, sort_order, source_image_url, source_url_id)
       VALUES ($1, 'extra', $2, $3, $4) ON CONFLICT DO NOTHING`,
      [kitId, index + 1, url, input.sourceUrlId],
    );
  }

  for (const competitionId of resolved.competitionIds) {
    await db.query(
      "INSERT INTO kit_competition (kit_id, competition_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [kitId, competitionId],
    );
  }

  if (candidate.sponsorName) {
    const slug = slugify(candidate.sponsorName);
    if (slug) {
      const sponsorRow = await db.query<{ id: string }>(
        `INSERT INTO sponsor (slug, name) VALUES ($1, $2)
         ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id`,
        [slug, candidate.sponsorName],
      );
      const sponsorId = sponsorRow.rows[0]?.id;
      if (sponsorId) {
        await db.query(
          `INSERT INTO kit_sponsor (kit_id, sponsor_id, placement) VALUES ($1, $2, 'front')
           ON CONFLICT DO NOTHING`,
          [kitId, sponsorId],
        );
      }
    }
  }

  const source = await db.query<{ kit_id: string }>(
    `INSERT INTO kit_source (kit_id, source, external_id, source_url_id, raw_page_id, parser_version)
     VALUES ($1, 'fka', $2, $3, $4, $5)
     ON CONFLICT (source, external_id) WHERE external_id IS NOT NULL DO UPDATE SET
       last_seen_at = now(),
       source_url_id = EXCLUDED.source_url_id,
       raw_page_id = COALESCE(EXCLUDED.raw_page_id, kit_source.raw_page_id),
       parser_version = EXCLUDED.parser_version
     RETURNING kit_id`,
    [
      kitId,
      candidate.fkaKitId,
      input.sourceUrlId,
      input.rawPageId,
      `${candidate.parser}@${candidate.parserVersion}`,
    ],
  );
  if (source.rows[0]?.kit_id !== kitId) {
    throw new Error(`FKA ${candidate.fkaKitId} is already linked to kit ${source.rows[0]?.kit_id}`);
  }

  // Learn the team's FKA id so that later pages without a CSV match can be mapped.
  if (candidate.fkaTeamId) {
    await db.query(
      `INSERT INTO external_ref (source, entity_kind, external_id, internal_id)
       VALUES ('fka', 'organization', $1, $2) ON CONFLICT DO NOTHING`,
      [candidate.fkaTeamId, resolved.organizationId],
    );
  }
  if (candidate.fkaTeamSlug) {
    const table = kind === "club" ? "club_profile" : "national_team_profile";
    await db.query(
      `UPDATE ${table} SET fka_team_slug = $2, fka_team_id = COALESCE(fka_team_id, $3)
       WHERE organization_id = $1 AND fka_team_slug IS NULL`,
      [resolved.organizationId, candidate.fkaTeamSlug, candidate.fkaTeamId],
    );
  }

  await upsertSourceUrlMatch(db, {
    sourceUrlId: input.sourceUrlId,
    organizationId: resolved.organizationId,
    organizationSeasonId,
    kitId,
    matchStatus: "kit_linked",
    matchMethod: "parsed_page",
    confidence: 1,
    matchedBy: `${candidate.parser}@${candidate.parserVersion}`,
  });

  return { kitId, created, organizationSeasonId, conflicts };
}
