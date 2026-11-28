import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { PoolClient } from "pg";
import { from as copyFrom } from "pg-copy-streams";
import { requireRow } from "../db.js";
import { parseFkaUrl } from "../fka-url.js";
import { isKitType, kitIdentityFrom } from "../kit-identity.js";
import { argValues, createScriptPool, hasFlag, printJson } from "./cli.js";

/**
 * Indlæser FKA-sitemaps og den matchede CSV i URL-registryet.
 *
 *   DATABASE_URL=... node dist/scripts/import-sitemap.js \
 *     --sitemaps <fil.txt ...> --csv fka-kit-urls-matched.csv [--dry-run]
 *
 * Alt kører i én transaktion: rå rækker COPY'es ind i midlertidige tabeller og flettes med
 * INSERT ... ON CONFLICT, så scriptet kan køres igen uden dubletter. Ikke-kits (træning,
 * merchandise) får status ignored med en årsag. CSV-rækker, der ikke kan mappes, bliver
 * ingest_issue-rækker i stedet for at blive skrevet ind.
 */

type CopyRow = (string | number | null)[];

function csvField(value: string | number | null): string {
  if (value === null) {
    return "";
  }
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** COPY med NULL som tom streng uden anførselstegn; tomme tekster skrives som "". */
function csvLine(row: CopyRow): string {
  return `${row.map((value) => (value === "" ? '""' : csvField(value))).join(",")}\n`;
}

async function copyRows(client: PoolClient, sql: string, rows: CopyRow[]): Promise<void> {
  const stream = client.query(copyFrom(sql));
  async function* lines() {
    for (const row of rows) {
      yield csvLine(row);
    }
  }
  await pipeline(Readable.from(lines()), stream);
}

type SitemapFile = { path: string; sha256: string; lines: string[] };

function readSitemap(path: string): SitemapFile {
  const content = readFileSync(path);
  return {
    path,
    sha256: createHash("sha256").update(content).digest("hex"),
    lines: content
      .toString("utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  };
}

type CsvRow = {
  clubId: string;
  season: string;
  fkaKitId: string;
  type: string;
  variant: string;
  url: string;
};

function readCsv(path: string): CsvRow[] {
  const [header, ...lines] = readFileSync(path, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.length > 0);
  const expected = "club_id,season,fka_kit_id,type,variant,url";
  if (header?.trim() !== expected) {
    throw new Error(`Unexpected CSV header; expected ${expected}`);
  }
  return lines.map((line) => {
    const [clubId = "", season = "", fkaKitId = "", type = "", variant = "", url = ""] =
      line.split(",");
    return { clubId, season, fkaKitId, type, variant, url };
  });
}

export async function importSitemaps(
  client: PoolClient,
  input: { sitemapPaths: string[]; csvPath: string | null },
): Promise<Record<string, unknown>> {
  const files = input.sitemapPaths.map(readSitemap);
  const rows: CopyRow[] = [];
  const invalid: { file: string; url: string }[] = [];
  let lineTotal = 0;
  for (const [fileIdx, file] of files.entries()) {
    for (const line of file.lines) {
      lineTotal += 1;
      const facts = parseFkaUrl(line);
      if (!facts) {
        invalid.push({ file: basename(file.path), url: line });
        continue;
      }
      rows.push([
        fileIdx,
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
        facts.ignoreReason ? "ignored" : "new",
        facts.ignoreReason,
      ]);
    }
  }

  await client.query(`CREATE TEMP TABLE tmp_sitemap_url (
    file_idx int, external_id text, url text, slug text, slug_stem text, slug_team text,
    slug_season_raw text, slug_remainder text, item_kind text, kit_type text, variant text,
    status text, ignore_reason text) ON COMMIT DROP`);
  await copyRows(client, "COPY tmp_sitemap_url FROM STDIN WITH (FORMAT csv)", rows);

  const importIds: string[] = [];
  const freshImports: boolean[] = [];
  for (const [fileIdx, file] of files.entries()) {
    const imported = await client.query<{ id: string; inserted: boolean }>(
      `INSERT INTO sitemap_import (source, filename, file_sha256, row_count)
       VALUES ('fka', $1, $2, $3)
       ON CONFLICT (source, file_sha256) DO UPDATE SET imported_at = now()
       RETURNING id, (xmax = 0) AS inserted`,
      [basename(file.path), file.sha256, file.lines.length],
    );
    const importRow = requireRow(imported.rows, "sitemap_import");
    importIds[fileIdx] = importRow.id;
    freshImports[fileIdx] = importRow.inserted === true;
  }

  // Hvilke ID'er er nye, og hvilken fil så dem først? (DISTINCT ON fjerner dubletter på tværs af filer.)
  await client.query(`CREATE TEMP TABLE tmp_sitemap_first ON COMMIT DROP AS
    SELECT DISTINCT ON (external_id) t.*, (su.id IS NULL) AS is_new
    FROM tmp_sitemap_url t
    LEFT JOIN source_url su ON su.source = 'fka' AND su.external_id = t.external_id
    ORDER BY external_id, file_idx`);
  await client.query("ANALYZE tmp_sitemap_first");
  // Tællerne skrives kun første gang en fil importeres; en genkørsel bevarer de oprindelige tal.
  await client.query(
    `UPDATE sitemap_import si SET new_count = c.new_count, seen_again_count = c.seen_again_count
     FROM (
       SELECT t.file_idx,
              count(DISTINCT t.external_id) FILTER (WHERE f.is_new AND f.file_idx = t.file_idx)::int AS new_count,
              count(DISTINCT t.external_id) FILTER (WHERE NOT (f.is_new AND f.file_idx = t.file_idx))::int
                AS seen_again_count
       FROM tmp_sitemap_url t JOIN tmp_sitemap_first f ON f.external_id = t.external_id
       GROUP BY t.file_idx
     ) c
     WHERE si.id = ($1::uuid[])[c.file_idx + 1] AND ($2::boolean[])[c.file_idx + 1]`,
    [importIds, freshImports],
  );

  const upsert = await client.query(
    `INSERT INTO source_url
       (source, external_id, url, slug, slug_stem, slug_team, slug_season_raw, slug_remainder,
        item_kind, kit_type_hint, variant_hint, status, ignore_reason, first_import_id)
     SELECT 'fka', f.external_id, f.url, f.slug, f.slug_stem, f.slug_team, f.slug_season_raw, f.slug_remainder,
            f.item_kind::source_item_kind, f.kit_type::kit_type, f.variant, f.status::source_url_status,
            f.ignore_reason, ($1::uuid[])[f.file_idx + 1]
     FROM tmp_sitemap_first f
     ON CONFLICT (source, external_id) DO UPDATE SET
       last_seen_in_sitemap_at = now(), updated_at = now()`,
    [importIds],
  );

  for (const bad of invalid) {
    await client.query(
      `INSERT INTO ingest_issue (code, severity, stage, fingerprint, message, details)
       VALUES ('invalid_url', 'warning', 'import', $1, 'Sitemap line is not an FKA detail URL', $2)
       ON CONFLICT (fingerprint) WHERE resolved_at IS NULL DO UPDATE SET
         occurrences = ingest_issue.occurrences + 1, last_seen_at = now()`,
      [
        `import:invalid_url:${createHash("sha1").update(bad.url).digest("hex")}`,
        JSON.stringify(bad),
      ],
    );
  }

  const summary: Record<string, unknown> = {
    sitemapFiles: files.length,
    sitemapLines: lineTotal,
    sitemapUniqueIds: Number(
      (await client.query<{ n: string }>("SELECT count(*) AS n FROM tmp_sitemap_first")).rows[0]?.n,
    ),
    sitemapInvalidLines: invalid.length,
    sourceUrlRowsUpserted: upsert.rowCount,
  };

  if (input.csvPath) {
    Object.assign(summary, await importMatchedCsv(client, input.csvPath));
  }
  return summary;
}

async function importMatchedCsv(
  client: PoolClient,
  csvPath: string,
): Promise<Record<string, unknown>> {
  const csv = readCsv(csvPath);
  const matchedBy = basename(csvPath);
  const rows: CopyRow[] = csv.map((row, index) => {
    const facts = parseFkaUrl(row.url);
    const identity = isKitType(row.type) ? kitIdentityFrom(row.type, row.variant || null) : null;
    return [
      index + 2,
      row.clubId,
      row.season,
      row.fkaKitId,
      row.type,
      row.variant,
      row.url,
      facts?.externalId ?? null,
      identity?.gkSlot ?? null,
      identity?.variantSlug ?? null,
      identity?.ordinal ?? null,
    ];
  });
  await client.query(`CREATE TEMP TABLE tmp_fka_matched (
    line int, club_id text, season text, fka_kit_id text, type text, variant text, url text,
    url_external_id text, gk_slot smallint, variant_slug text, ordinal smallint) ON COMMIT DROP`);
  await copyRows(client, "COPY tmp_fka_matched FROM STDIN WITH (FORMAT csv)", rows);

  // Klassificér hver række én gang; kun rækker uden fejl skrives ind.
  // Én gruppering i stedet for en korreleret underforespørgsel pr. række (kvadratisk på 29k rækker).
  await client.query(`CREATE TEMP TABLE tmp_fka_clubs ON COMMIT DROP AS
    SELECT fka_kit_id, count(DISTINCT club_id) AS club_count FROM tmp_fka_matched GROUP BY fka_kit_id`);
  await client.query("ANALYZE tmp_fka_matched");
  await client.query("ANALYZE tmp_fka_clubs");
  await client.query(`CREATE TEMP TABLE tmp_fka_checked ON COMMIT DROP AS
    SELECT t.*, su.id AS source_url_id, su.kit_type_hint::text AS slug_type,
           o.id AS organization_id, cs.id AS season_id, k.club_count,
           CASE
             WHEN t.url_external_id IS NULL OR t.url_external_id <> ltrim(t.fka_kit_id, '0') THEN 'csv_url_mismatch'
             WHEN su.id IS NULL THEN 'csv_url_not_in_sitemap'
             WHEN k.club_count > 1
               THEN 'csv_conflicting_match'
             WHEN o.id IS NULL THEN 'unmapped_organization'
             WHEN cs.id IS NULL THEN 'unknown_season'
             WHEN t.type NOT IN ('home','away','third','fourth','gk','special') THEN 'csv_type_mismatch'
             ELSE NULL
           END AS error_code
    FROM tmp_fka_matched t
    JOIN tmp_fka_clubs k ON k.fka_kit_id = t.fka_kit_id
    LEFT JOIN source_url su ON su.source = 'fka' AND su.external_id = t.url_external_id
    LEFT JOIN organization o ON t.club_id ~* '^[0-9a-f-]{36}$' AND o.id = t.club_id::uuid
    LEFT JOIN canonical_season cs ON cs.label = t.season`);

  await client.query(
    `INSERT INTO ingest_issue (code, severity, stage, fingerprint, source_url_id, entity_kind, entity_id, message, details)
     SELECT c.error_code, 'error', 'import', 'import:' || c.error_code || ':' || c.fka_kit_id || ':' || c.club_id,
            c.source_url_id, 'organization', c.organization_id,
            'CSV row not imported: ' || c.error_code,
            jsonb_build_object('line', c.line, 'club_id', c.club_id, 'season', c.season,
                               'fka_kit_id', c.fka_kit_id, 'type', c.type, 'variant', c.variant, 'url', c.url,
                               'file', $1::text)
     FROM tmp_fka_checked c WHERE c.error_code IS NOT NULL
     ON CONFLICT (fingerprint) WHERE resolved_at IS NULL DO UPDATE SET
       occurrences = ingest_issue.occurrences + 1, last_seen_at = now()`,
    [matchedBy],
  );
  // Advarsel: CSV-typen afviger fra slug'ens type (rækken importeres med CSV'ens forventning).
  await client.query(
    `INSERT INTO ingest_issue (code, severity, stage, fingerprint, source_url_id, message, details)
     SELECT 'csv_type_mismatch', 'warning', 'import', 'import:csv_type_mismatch:' || c.fka_kit_id,
            c.source_url_id, 'CSV type differs from URL slug type',
            jsonb_build_object('line', c.line, 'csv_type', c.type, 'slug_type', c.slug_type, 'url', c.url)
     FROM tmp_fka_checked c
     WHERE c.error_code IS NULL AND c.slug_type IS NOT NULL AND c.slug_type <> c.type
     ON CONFLICT (fingerprint) WHERE resolved_at IS NULL DO UPDATE SET
       occurrences = ingest_issue.occurrences + 1, last_seen_at = now()`,
  );

  const orgSeasons = await client.query(
    `INSERT INTO organization_season (organization_id, season_id)
     SELECT DISTINCT organization_id, season_id FROM tmp_fka_checked WHERE error_code IS NULL
     ON CONFLICT (organization_id, season_id) DO NOTHING`,
  );
  const matches = await client.query(
    `INSERT INTO source_url_match
       (source_url_id, organization_id, organization_season_id, match_status, match_method,
        expected_season_label, expected_type, expected_variant, expected_gk_slot, expected_variant_slug,
        expected_ordinal, confidence, matched_by)
     SELECT DISTINCT ON (c.source_url_id)
            c.source_url_id, c.organization_id, os.id, 'season_matched', 'csv_import',
            c.season, c.type::kit_type, NULLIF(c.variant, ''), c.gk_slot, c.variant_slug, c.ordinal,
            0.900, $1::text
     FROM tmp_fka_checked c
     JOIN organization_season os ON os.organization_id = c.organization_id AND os.season_id = c.season_id
     WHERE c.error_code IS NULL
     ORDER BY c.source_url_id, c.line
     ON CONFLICT (source_url_id) DO NOTHING`,
    [matchedBy],
  );
  const counts = await client.query<{ total: string; ok: string; errors: string }>(
    `SELECT count(*) AS total, count(*) FILTER (WHERE error_code IS NULL) AS ok,
            count(*) FILTER (WHERE error_code IS NOT NULL) AS errors FROM tmp_fka_checked`,
  );
  const errorsByCode = await client.query(
    `SELECT error_code AS code, count(*)::int AS n FROM tmp_fka_checked
     WHERE error_code IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`,
  );
  return {
    csvRows: Number(counts.rows[0]?.total),
    csvRowsValid: Number(counts.rows[0]?.ok),
    csvRowsRejected: Number(counts.rows[0]?.errors),
    csvRejectedByCode: errorsByCode.rows,
    organizationSeasonsCreated: orgSeasons.rowCount,
    matchesInserted: matches.rowCount,
  };
}

export async function registryCounts(client: PoolClient): Promise<Record<string, unknown>> {
  const q = async (sql: string) => (await client.query(sql)).rows;
  return {
    sourceUrlTotal: (await q("SELECT count(*)::int AS n FROM source_url"))[0],
    byItemKind: await q(
      "SELECT item_kind, count(*)::int AS n FROM source_url GROUP BY 1 ORDER BY 2 DESC",
    ),
    byStatus: await q(
      "SELECT status, count(*)::int AS n FROM source_url GROUP BY 1 ORDER BY 2 DESC",
    ),
    byIgnoreReason: await q(
      "SELECT ignore_reason, count(*)::int AS n FROM source_url WHERE ignore_reason IS NOT NULL GROUP BY 1 ORDER BY 2 DESC",
    ),
    kitTypeHints: await q(
      "SELECT kit_type_hint, count(*)::int AS n FROM source_url WHERE kit_type_hint IS NOT NULL GROUP BY 1 ORDER BY 2 DESC",
    ),
    matchesByStatus: await q(
      "SELECT match_status, match_method, count(*)::int AS n FROM source_url_match GROUP BY 1, 2 ORDER BY 3 DESC",
    ),
    matchedOrganizations: (
      await q("SELECT count(DISTINCT organization_id)::int AS n FROM source_url_match")
    )[0],
    sitemapImports: await q(
      "SELECT filename, row_count, new_count, seen_again_count FROM sitemap_import ORDER BY imported_at, filename",
    ),
    openIssuesByCode: await q(
      `SELECT stage, code, severity, count(*)::int AS n FROM ingest_issue
       WHERE resolved_at IS NULL GROUP BY 1, 2, 3 ORDER BY 4 DESC`,
    ),
  };
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const sitemapPaths = argValues(argv, "--sitemaps");
  const csvPath = argValues(argv, "--csv")[0] ?? null;
  const dryRun = hasFlag(argv, "--dry-run");
  if (sitemapPaths.length === 0 && !csvPath) {
    throw new Error("Usage: import-sitemap --sitemaps <files...> [--csv <file>] [--dry-run]");
  }
  const pool = createScriptPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const summary = await importSitemaps(client, { sitemapPaths, csvPath });
    const counts = await registryCounts(client);
    if (dryRun) {
      await client.query("ROLLBACK");
    } else {
      await client.query("COMMIT");
    }
    printJson(dryRun ? "DRY RUN (rolled back)" : "IMPORTED", { summary, counts });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("import-sitemap.js")) {
  main().catch((error) => {
    process.stderr.write(
      `import-sitemap failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  });
}
