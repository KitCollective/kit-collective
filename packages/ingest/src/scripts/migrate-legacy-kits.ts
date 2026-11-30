import type { KitType } from "@kit/domain";
import type { PoolClient } from "pg";
import { requireRow } from "../db.js";
import { recordIssue } from "../issues.js";
import { identityKey, kitIdentityFrom, slugify } from "../kit-identity.js";
import { upsertSourceUrlMatch } from "../source-url-match.js";
import { createScriptPool, hasFlag, printJson } from "./cli.js";

/**
 * Data migration of the existing kits into the organization model (requires migrations 0042-0044
 * and that import-sitemap has run):
 *   1. Each kit gets organization_season_id + unique identity (type, gk_slot, variant_slug, ordinal).
 *   2. The legacy FKA references (external_id system 'fkapi': numeric, "slug/id" or bare slug)
 *      are mapped to numeric FKA ids through source_url and written as kit_source rows.
 *   3. Clubs without FKA URLs are flagged in the issue list (missing_club) with proposals from slug_team.
 * Nothing is deleted. Everything runs in one transaction; --dry-run rolls back.
 *
 *   DATABASE_URL=... node dist/scripts/migrate-legacy-kits.js [--dry-run]
 */

const MATCHED_BY = "migrate-legacy-kits";

type LegacyKit = {
  id: string;
  organization_id: string | null;
  canonical_season_id: string | null;
  season_label: string;
  type: KitType;
  variant: string | null;
  organization_season_id: string | null;
  created_at: Date;
};

type LegacyRef = { kit_id: string; value: string };

async function counts(client: PoolClient): Promise<Record<string, number>> {
  const row = (
    await client.query<Record<string, number>>(
      `SELECT (SELECT count(*) FROM kit)::int AS kits,
              (SELECT count(*) FROM kit WHERE organization_season_id IS NOT NULL)::int AS kits_in_org_model,
              (SELECT count(*) FROM kit_source)::int AS kit_source_rows,
              (SELECT count(*) FROM kit_source WHERE source = 'fka' AND external_id IS NOT NULL)::int AS kit_source_fka_ids,
              (SELECT count(*) FROM source_url_match WHERE match_status = 'kit_linked')::int AS urls_kit_linked,
              (SELECT count(*) FROM organization_season)::int AS organization_seasons,
              (SELECT count(*) FROM kit_photo)::int AS kit_photos,
              (SELECT count(*) FROM external_id WHERE system = 'fkapi' AND entity_type = 'kit')::int AS legacy_fka_refs`,
    )
  ).rows[0];
  return row ?? {};
}

/** 1. Organization season and identity for each kit. */
async function assignIdentities(client: PoolClient): Promise<Record<string, number>> {
  const kits = (
    await client.query<LegacyKit>(
      `SELECT k.id, COALESCE(k.club_id, k.national_team_id) AS organization_id, s.canonical_season_id,
              s.label AS season_label, k.type, k.variant, k.organization_season_id, k.created_at
       FROM kit k JOIN season s ON s.id = k.season_id
       ORDER BY k.created_at, k.id`,
    )
  ).rows;
  let assigned = 0;
  let alreadyAssigned = 0;
  let collisions = 0;
  let unmapped = 0;
  for (const kit of kits) {
    if (kit.organization_season_id) {
      alreadyAssigned += 1;
      continue;
    }
    if (!kit.organization_id || !kit.canonical_season_id) {
      unmapped += 1;
      await recordIssue(client, {
        code: kit.organization_id ? "unknown_season" : "unmapped_organization",
        severity: "error",
        stage: "legacy_migration",
        entityKind: "kit",
        entityId: kit.id,
        message: "Legacy kit has no organization or canonical season",
        details: { season: kit.season_label },
      });
      continue;
    }
    const orgSeason = await client.query<{ id: string }>(
      `INSERT INTO organization_season (organization_id, season_id) VALUES ($1, $2)
       ON CONFLICT (organization_id, season_id) DO UPDATE SET organization_id = EXCLUDED.organization_id
       RETURNING id`,
      [kit.organization_id, kit.canonical_season_id],
    );
    const organizationSeasonId = requireRow(orgSeason.rows, "organization_season").id;
    const identity = kitIdentityFrom(kit.type, kit.variant);
    const taken = await client.query<{ id: string }>(
      `SELECT id FROM kit WHERE organization_season_id = $1 AND type = $2 AND gk_slot = $3
         AND variant_slug = $4 AND ordinal = $5 AND id <> $6`,
      [
        organizationSeasonId,
        identity.type,
        identity.gkSlot,
        identity.variantSlug,
        identity.ordinal,
        kit.id,
      ],
    );
    if (taken.rows[0]) {
      collisions += 1;
      await recordIssue(client, {
        code: "legacy_identity_collision",
        severity: "error",
        stage: "legacy_migration",
        entityKind: "kit",
        entityId: kit.id,
        message: "Another kit already has this identity; left outside the organization model",
        details: { identity: identityKey(identity), otherKitId: taken.rows[0].id },
      });
      continue;
    }
    await client.query(
      `UPDATE kit SET organization_season_id = $2, gk_slot = $3, variant_slug = $4, ordinal = $5
       WHERE id = $1 AND organization_season_id IS NULL`,
      [kit.id, organizationSeasonId, identity.gkSlot, identity.variantSlug, identity.ordinal],
    );
    assigned += 1;
  }
  return { kitsSeen: kits.length, assigned, alreadyAssigned, collisions, unmapped };
}

type Resolution =
  | { ok: true; externalId: string; sourceUrlId: string; method: string }
  | { ok: false; code: "legacy_slug_unmapped" | "legacy_slug_ambiguous"; candidates: string[] };

/**
 * Tries the kit's new FKA team slug (the slug_team used by the organization's CSV-matched URLs)
 * instead of the old one: "aalborg-2010-11-away-kit" → "aalborg-boldspilklub-2010-11-away-kit".
 * Only an unambiguous hit is accepted.
 */
async function renamedTeamStem(
  client: PoolClient,
  kitId: string,
  legacyStem: string,
): Promise<{ externalId: string; sourceUrlId: string } | null> {
  const rest = legacyStem.match(/-((?:18|19|20)\d{2}(?:-\d{2})?-.+)$/)?.[1];
  if (!rest) {
    return null;
  }
  const result = await client.query<{ id: string; external_id: string }>(
    `WITH teams AS (
       SELECT DISTINCT su.slug_team FROM kit k
       JOIN source_url_match m ON m.organization_id = COALESCE(k.club_id, k.national_team_id)
       JOIN source_url su ON su.id = m.source_url_id
       WHERE k.id = $1 AND su.slug_team IS NOT NULL
     )
     SELECT su.id, su.external_id FROM source_url su JOIN teams t ON su.slug_stem = t.slug_team || '-' || $2
     WHERE su.source = 'fka'`,
    [kitId, rest],
  );
  return result.rows.length === 1 && result.rows[0]
    ? { externalId: result.rows[0].external_id, sourceUrlId: result.rows[0].id }
    : null;
}

/** Same season and same words after the team name, in any order (gk-champion ≈ champion-gk). */
function sameSeasonAndTokens(slugStem: string, legacyRest: string): boolean {
  const rest = slugStem.match(/-((?:18|19|20)\d{2}(?:-\d{2})?-.+)$/)?.[1];
  if (!rest) {
    return false;
  }
  const sorted = (value: string) => value.split("-").sort().join("-");
  const season = (value: string) => value.match(/^(?:18|19|20)\d{2}(?:-\d{2})?/)?.[0];
  return season(rest) === season(legacyRest) && sorted(rest) === sorted(legacyRest);
}

async function resolveLegacyRef(
  client: PoolClient,
  kitId: string,
  value: string,
): Promise<Resolution> {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
  const numeric = trimmed.match(/^(\d+)$/)?.[1];
  const slashed = trimmed.match(/^([a-z0-9-]+-kit)\/(\d+)$/);
  const lookupId = numeric ?? slashed?.[2];
  if (lookupId) {
    const byId = await client.query<{ id: string; external_id: string; slug_stem: string }>(
      "SELECT id, external_id, slug_stem FROM source_url WHERE source = 'fka' AND external_id = $1",
      [String(Number(lookupId))],
    );
    const row = byId.rows[0];
    if (row && (!slashed || row.slug_stem === slashed[1])) {
      return {
        ok: true,
        externalId: row.external_id,
        sourceUrlId: row.id,
        method: numeric ? "numeric_id" : "slug_with_id",
      };
    }
    // FKA has renamed the team's slug (aalborg → aalborg-boldspilklub): the id exists, and the season
    // + type after the team name are identical.
    const legacyRest = slashed?.[1]?.match(/-((?:18|19|20)\d{2}(?:-\d{2})?-.+)$/)?.[1];
    if (row && legacyRest && sameSeasonAndTokens(row.slug_stem, legacyRest)) {
      return {
        ok: true,
        externalId: row.external_id,
        sourceUrlId: row.id,
        method: "slug_with_id_renamed_team",
      };
    }
  }
  const stem = slashed?.[1] ?? (numeric ? null : trimmed);
  if (stem) {
    const byStem = await client.query<{ id: string; external_id: string }>(
      "SELECT id, external_id FROM source_url WHERE source = 'fka' AND slug_stem = $1",
      [stem],
    );
    if (byStem.rows.length === 1 && byStem.rows[0]) {
      return {
        ok: true,
        externalId: byStem.rows[0].external_id,
        sourceUrlId: byStem.rows[0].id,
        method: "slug_stem",
      };
    }
    if (byStem.rows.length === 0) {
      const renamed = await renamedTeamStem(client, kitId, stem);
      if (renamed) {
        return { ok: true, ...renamed, method: "slug_stem_renamed_team" };
      }
    }
    // Several pages with the same slug (e.g. two away kits): use the kit's identity through the CSV match.
    const byIdentity = await client.query<{ id: string; external_id: string }>(
      `SELECT su.id, su.external_id
       FROM kit k
       JOIN source_url_match m ON m.organization_season_id = k.organization_season_id
        AND m.expected_type = k.type AND m.expected_gk_slot = k.gk_slot
        AND m.expected_variant_slug = k.variant_slug AND m.expected_ordinal = k.ordinal
       JOIN source_url su ON su.id = m.source_url_id
       WHERE k.id = $1 AND ($2::text IS NULL OR su.slug_stem = $2 OR $3)`,
      [kitId, stem, byStem.rows.length === 0],
    );
    if (byIdentity.rows.length === 1 && byIdentity.rows[0]) {
      return {
        ok: true,
        externalId: byIdentity.rows[0].external_id,
        sourceUrlId: byIdentity.rows[0].id,
        method: byStem.rows.length > 1 ? "slug_stem_disambiguated_by_identity" : "identity_match",
      };
    }
    if (byStem.rows.length > 1) {
      return {
        ok: false,
        code: "legacy_slug_ambiguous",
        candidates: byStem.rows.map((r) => r.external_id),
      };
    }
  }
  return { ok: false, code: "legacy_slug_unmapped", candidates: [] };
}

/** 2. Legacy FKA references → numeric FKA ids and kit_source. */
async function mapLegacyRefs(client: PoolClient): Promise<Record<string, unknown>> {
  const refs = (
    await client.query<LegacyRef>(
      `SELECT e.entity_id AS kit_id, e.value FROM external_id e
       JOIN kit k ON k.id = e.entity_id
       WHERE e.system = 'fkapi' AND e.entity_type = 'kit'
       -- References with an id first: they teach the team's new FKA slug, which bare slugs then use.
       ORDER BY (e.value ~ '\\d+/?$') DESC, e.value`,
    )
  ).rows;
  const byShape = { numeric: 0, slugWithId: 0, slugOnly: 0 };
  const byMethod: Record<string, number> = {};
  let mapped = 0;
  let unmapped = 0;
  let ambiguous = 0;
  let conflicts = 0;
  let slugOnlyMapped = 0;
  for (const ref of refs) {
    const shape = /^\d+$/.test(ref.value)
      ? "numeric"
      : /\/\d+\/?$/.test(ref.value)
        ? "slugWithId"
        : "slugOnly";
    byShape[shape] += 1;
    const resolution = await resolveLegacyRef(client, ref.kit_id, ref.value);
    if (!resolution.ok) {
      if (resolution.code === "legacy_slug_ambiguous") {
        ambiguous += 1;
      } else {
        unmapped += 1;
      }
      // The provenance is kept even though the id could not be found.
      await client.query(
        `INSERT INTO kit_source (kit_id, source, external_id, legacy_ref)
         VALUES ($1, 'fkapi', NULL, $2) ON CONFLICT DO NOTHING`,
        [ref.kit_id, ref.value],
      );
      await recordIssue(client, {
        code: resolution.code,
        severity: "warning",
        stage: "legacy_migration",
        entityKind: "kit",
        entityId: ref.kit_id,
        message:
          resolution.code === "legacy_slug_ambiguous"
            ? "Legacy FKA slug matches several FKA ids"
            : "Legacy FKA slug not found in the sitemap registry",
        details: { legacyRef: ref.value, candidates: resolution.candidates },
      });
      continue;
    }
    const inserted = await client.query<{ kit_id: string }>(
      `INSERT INTO kit_source (kit_id, source, external_id, legacy_ref, source_url_id)
       VALUES ($1, 'fka', $2, $3, $4)
       ON CONFLICT (source, external_id) WHERE external_id IS NOT NULL DO UPDATE SET
         legacy_ref = COALESCE(kit_source.legacy_ref, EXCLUDED.legacy_ref)
       RETURNING kit_id`,
      [ref.kit_id, resolution.externalId, ref.value, resolution.sourceUrlId],
    );
    if (inserted.rows[0]?.kit_id !== ref.kit_id) {
      conflicts += 1;
      await client.query(
        `INSERT INTO kit_source (kit_id, source, external_id, legacy_ref)
         VALUES ($1, 'fkapi', NULL, $2) ON CONFLICT DO NOTHING`,
        [ref.kit_id, ref.value],
      );
      await recordIssue(client, {
        code: "legacy_source_conflict",
        severity: "error",
        stage: "legacy_migration",
        entityKind: "kit",
        entityId: ref.kit_id,
        sourceUrlId: resolution.sourceUrlId,
        message: "FKA id is already linked to another kit",
        details: {
          legacyRef: ref.value,
          fkaId: resolution.externalId,
          otherKitId: inserted.rows[0]?.kit_id,
        },
      });
      continue;
    }
    mapped += 1;
    if (shape === "slugOnly") {
      slugOnlyMapped += 1;
    }
    byMethod[resolution.method] = (byMethod[resolution.method] ?? 0) + 1;
    const kit = await client.query<{
      organization_id: string;
      organization_season_id: string | null;
    }>(
      `SELECT COALESCE(k.club_id, k.national_team_id) AS organization_id, k.organization_season_id
       FROM kit k WHERE k.id = $1`,
      [ref.kit_id],
    );
    const row = kit.rows[0];
    if (row?.organization_season_id) {
      await upsertSourceUrlMatch(client, {
        sourceUrlId: resolution.sourceUrlId,
        organizationId: row.organization_id,
        organizationSeasonId: row.organization_season_id,
        kitId: ref.kit_id,
        matchStatus: "kit_linked",
        matchMethod: "legacy_kit",
        confidence:
          resolution.method === "numeric_id" || resolution.method === "slug_with_id" ? 1 : 0.95,
        matchedBy: MATCHED_BY,
      });
    }
  }
  return {
    legacyRefs: refs.length,
    byShape,
    mapped,
    slugOnlyMapped,
    byMethod,
    unmapped,
    ambiguous,
    conflicts,
  };
}

const CLUB_NOISE = new Set([
  "fc",
  "ff",
  "if",
  "bk",
  "sk",
  "ik",
  "afc",
  "cf",
  "ac",
  "as",
  "sc",
  "sv",
  "fk",
  "nk",
  "club",
  "de",
  "cd",
  "sd",
  "ud",
  "rc",
  "kv",
  "kaa",
  "krc",
  "vfl",
  "vfb",
  "tsv",
  "fsv",
  "1",
  "calcio",
  "football",
]);

function coreSlug(slug: string): string {
  return slug
    .split("-")
    .filter((token) => !CLUB_NOISE.has(token))
    .join("-");
}

function trigrams(value: string): Set<string> {
  const padded = `  ${value.replaceAll("-", " ")} `;
  const out = new Set<string>();
  for (let i = 0; i < padded.length - 2; i += 1) {
    out.add(padded.slice(i, i + 3));
  }
  return out;
}

function similarity(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const gram of a) {
    if (b.has(gram)) {
      shared += 1;
    }
  }
  return shared / (a.size + b.size - shared || 1);
}

/** 3. Clubs without FKA URLs: flag them with proposals from slug_team. */
async function flagMissingClubs(client: PoolClient): Promise<Record<string, unknown>> {
  const missing = (
    await client.query<{ id: string; names: string[] | null; country: string; kind: string }>(
      `SELECT o.id, c.iso3166 AS country, cl.kind::text AS kind,
              (SELECT array_agg(DISTINCT x.text) FROM catalog_label x
               WHERE x.entity_type = 'club' AND x.entity_id = o.id) AS names
       FROM organization o
       JOIN country c ON c.id = o.country_id
       JOIN club cl ON cl.id = o.id
       WHERE o.kind = 'club'
         AND NOT EXISTS (SELECT 1 FROM source_url_match m WHERE m.organization_id = o.id)`,
    )
  ).rows;
  const teams = (
    await client.query<{ slug_team: string; n: number; mapped_to: string[] | null }>(
      `SELECT su.slug_team, count(*)::int AS n,
              array_remove(array_agg(DISTINCT m.organization_id::text), NULL) AS mapped_to
       FROM source_url su LEFT JOIN source_url_match m ON m.source_url_id = su.id
       WHERE su.item_kind IN ('kit', 'gk_kit') AND su.slug_team IS NOT NULL
       GROUP BY su.slug_team`,
    )
  ).rows.map((row) => ({ ...row, grams: trigrams(coreSlug(row.slug_team) || row.slug_team) }));

  let withExact = 0;
  let withProposals = 0;
  let withoutProposals = 0;
  for (const club of missing) {
    const slugs = [...new Set((club.names ?? []).map(slugify).filter((s) => s.length > 0))];
    const proposals: {
      slugTeam: string;
      score: number;
      kitUrls: number;
      alreadyMappedTo: string[];
    }[] = [];
    for (const team of teams) {
      let best = 0;
      for (const slug of slugs) {
        if (team.slug_team === slug) {
          best = 1;
          break;
        }
        const core = coreSlug(slug) || slug;
        if (core === (coreSlug(team.slug_team) || team.slug_team)) {
          best = Math.max(best, 0.9);
          continue;
        }
        best = Math.max(best, similarity(trigrams(core), team.grams) * 0.85);
      }
      if (best >= 0.5) {
        proposals.push({
          slugTeam: team.slug_team,
          score: Math.round(best * 1000) / 1000,
          kitUrls: team.n,
          alreadyMappedTo: team.mapped_to ?? [],
        });
      }
    }
    proposals.sort((a, b) => b.score - a.score || b.kitUrls - a.kitUrls);
    const top = proposals.slice(0, 5);
    if (top[0]?.score === 1) {
      withExact += 1;
    }
    if (top.length > 0) {
      withProposals += 1;
    } else {
      withoutProposals += 1;
    }
    await recordIssue(client, {
      code: "missing_club",
      severity: "warning",
      stage: "legacy_migration",
      entityKind: "organization",
      entityId: club.id,
      message:
        top.length > 0
          ? `Club has no FKA kit URLs; ${top.length} slug_team proposal(s)`
          : "Club has no FKA kit URLs and no slug_team proposal",
      details: { names: club.names, country: club.country, clubKind: club.kind, proposals: top },
    });
  }
  return {
    clubsWithoutFkaUrls: missing.length,
    byClubKind: missing.reduce<Record<string, number>>((acc, club) => {
      acc[club.kind] = (acc[club.kind] ?? 0) + 1;
      return acc;
    }, {}),
    withExactSlugProposal: withExact,
    withProposals,
    withoutProposals,
  };
}

async function main(): Promise<void> {
  const dryRun = hasFlag(process.argv.slice(2), "--dry-run");
  const pool = createScriptPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const before = await counts(client);
    const identities = await assignIdentities(client);
    const refs = await mapLegacyRefs(client);
    const clubs = await flagMissingClubs(client);
    const after = await counts(client);
    if (after.kits !== before.kits || after.kit_photos !== before.kit_photos) {
      throw new Error("Kit or kit_photo count changed during migration; rolling back");
    }
    if (dryRun) {
      await client.query("ROLLBACK");
    } else {
      await client.query("COMMIT");
    }
    printJson(dryRun ? "DRY RUN (rolled back)" : "MIGRATED", {
      before,
      identities,
      refs,
      clubs,
      after,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("migrate-legacy-kits.js")) {
  main().catch((error) => {
    process.stderr.write(
      `migrate-legacy-kits failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  });
}
