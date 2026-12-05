import type { Queryable } from "./db.js";
import { canonicalSeasonLabel } from "./kit-identity.js";

/** An organization's name from catalog_label (en, else mul, else da). */
const ORG_NAME_SQL = `(
  SELECT cl.text FROM catalog_label cl
  WHERE cl.entity_id = o.id AND cl.kind = 'label'
    AND cl.entity_type::text = o.kind::text
  ORDER BY CASE cl.locale WHEN 'en' THEN 0 WHEN 'mul' THEN 1 WHEN 'da' THEN 2 ELSE 3 END
  LIMIT 1)`;

/** Clubs and national teams whose name contains `q`, for picking a job's scope in Admin. */
export async function searchOrganizations(
  db: Queryable,
  filter: { q: string; limit: number },
): Promise<Array<{ id: string; kind: string; name: string; countryIso: string | null }>> {
  const pattern = `%${filter.q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  const result = await db.query<{
    id: string;
    kind: string;
    name: string;
    country_iso: string | null;
  }>(
    `SELECT * FROM (
       SELECT o.id, o.kind::text AS kind, ${ORG_NAME_SQL} AS name, c.iso3166 AS country_iso
       FROM organization o JOIN country c ON c.id = o.country_id
     ) named
     WHERE name ILIKE $1
     ORDER BY name, id
     LIMIT $2`,
    [pattern, filter.limit],
  );
  return result.rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    name: row.name,
    countryIso: row.country_iso,
  }));
}

export type ClubOverviewFilter = {
  countryIso?: string;
  competitionId?: string;
  seasonFrom?: string;
  seasonTo?: string;
  /** missing = has URLs that are not validated; failed = has failed/blocked ones; complete = all linked. */
  status?: "missing" | "failed" | "complete";
  kind?: "club" | "national_team";
  limit?: number;
  offset?: number;
};

export type ClubCoverageRow = {
  organizationId: string;
  kind: string;
  name: string | null;
  countryIso: string | null;
  kitsInMasterData: number;
  urlsExpected: number;
  urlsFetched: number;
  urlsValidated: number;
  urlsFailed: number;
  urlsPending: number;
  lastScrapedAt: string | null;
  seasonsMissing: string[];
};

function seasonParam(value: string | undefined): string | null {
  return value ? (canonicalSeasonLabel(value) ?? null) : null;
}

/**
 * Overview per organization: kits in master data, expected URLs (matched kit URLs),
 * fetched, validated (linked to a kit), failed, last fetched and seasons without validated kits.
 */
export async function clubsOverview(
  db: Queryable,
  filter: ClubOverviewFilter,
): Promise<ClubCoverageRow[]> {
  return (await clubsOverviewWithTotal(db, filter)).rows;
}

/** One page of the club overview for Staff in Admin, with how many rows match in all. */
/**
 * Every club and national team with a country, with its coverage under the season bounds and the
 * competition: the `orgs` the Coverage list and its counts read (ticket 47). The placeholders are
 * the caller's, so each query numbers its own parameters.
 */
function coverageOrgsCte(at: { competition: string; from: string; to: string }): string {
  return `WITH bounds AS (
       SELECT (SELECT starts_on FROM canonical_season WHERE label = ${at.from}) AS f,
              (SELECT starts_on FROM canonical_season WHERE label = ${at.to}) AS t
     ),
     urls AS (
       SELECT m.organization_id, cs.label, su.status, m.match_status, su.last_fetched_ok_at
       FROM source_url_match m
       JOIN source_url su ON su.id = m.source_url_id
       JOIN organization_season os ON os.id = m.organization_season_id
       JOIN canonical_season cs ON cs.id = os.season_id, bounds b
       WHERE su.item_kind IN ('kit', 'gk_kit')
         AND (b.f IS NULL OR cs.starts_on >= b.f) AND (b.t IS NULL OR cs.starts_on <= b.t)
     ),
     per_org AS (
       SELECT organization_id,
              count(*)::int AS expected,
              count(*) FILTER (WHERE status = 'fetched')::int AS fetched,
              count(*) FILTER (WHERE match_status = 'kit_linked')::int AS validated,
              count(*) FILTER (WHERE status IN ('failed', 'blocked'))::int AS failed,
              count(*) FILTER (WHERE status = 'new')::int AS pending,
              max(last_fetched_ok_at) AS last_scraped_at,
              array_agg(DISTINCT label ORDER BY label) FILTER (WHERE match_status <> 'kit_linked') AS seasons_missing
       FROM urls GROUP BY organization_id
     ),
     kits AS (
       SELECT os.organization_id, count(*)::int AS kits
       FROM kit k JOIN organization_season os ON os.id = k.organization_season_id
       JOIN canonical_season cs ON cs.id = os.season_id, bounds b
       WHERE (b.f IS NULL OR cs.starts_on >= b.f) AND (b.t IS NULL OR cs.starts_on <= b.t)
       GROUP BY os.organization_id
     ),
     orgs AS (
       SELECT o.id, o.kind::text AS kind, c.iso3166 AS country_iso, o.country_id,
              COALESCE(k.kits, 0) AS kits, COALESCE(p.expected, 0) AS expected,
              COALESCE(p.fetched, 0) AS fetched, COALESCE(p.validated, 0) AS validated,
              COALESCE(p.failed, 0) AS failed, COALESCE(p.pending, 0) AS pending,
              p.last_scraped_at, p.seasons_missing,
              COALESCE(p.expected, 0) > COALESCE(p.validated, 0) AS is_missing,
              COALESCE(p.failed, 0) > 0 AS is_failed,
              COALESCE(p.expected, 0) > 0 AND p.expected = p.validated AS is_complete
       FROM organization o
       JOIN country c ON c.id = o.country_id
       LEFT JOIN per_org p ON p.organization_id = o.id
       LEFT JOIN kits k ON k.organization_id = o.id
       WHERE (${at.competition}::uuid IS NULL OR EXISTS (
               SELECT 1 FROM team t JOIN competition_season cs2 ON cs2.id = t.competition_season_id
               WHERE t.organization_id = o.id AND cs2.competition_id = ${at.competition}))
     )`;
}

export type CoverageCounts = {
  /** Every club and national team under the season range and competition. */
  totalAll: number;
  /** Each filter's values under the other filters, most first; values with none left out. */
  status: { value: "missing" | "failed" | "complete"; count: number }[];
  kind: { value: "club" | "national_team"; count: number }[];
  country: { value: string; label: string | null; count: number }[];
};

type CoverageFacet = "status" | "kind" | "country";

/** How many clubs each Coverage filter value holds (ticket 47): one grouped read. */
export async function countCoverage(
  db: Queryable,
  filter: Omit<ClubOverviewFilter, "limit" | "offset">,
): Promise<CoverageCounts> {
  const result = await db.query<{
    kind: "club" | "national_team";
    country_iso: string;
    country_label: string | null;
    is_missing: boolean;
    is_failed: boolean;
    is_complete: boolean;
    count: number;
  }>(
    `${coverageOrgsCte({ competition: "$1", from: "$2", to: "$3" })}
     SELECT o.kind, o.country_iso,
            (SELECT cl.text FROM catalog_label cl
             WHERE cl.entity_type = 'country' AND cl.entity_id = o.country_id AND cl.kind = 'label'
             ORDER BY CASE cl.locale WHEN 'en' THEN 0 WHEN 'da' THEN 1 ELSE 2 END LIMIT 1)
              AS country_label,
            o.is_missing, o.is_failed, o.is_complete, count(*)::int AS count
     FROM orgs o
     GROUP BY 1, 2, 3, 4, 5, 6`,
    [filter.competitionId ?? null, seasonParam(filter.seasonFrom), seasonParam(filter.seasonTo)],
  );
  type Row = (typeof result.rows)[number];
  const statusOf: Record<"missing" | "failed" | "complete", (row: Row) => boolean> = {
    missing: (row) => row.is_missing,
    failed: (row) => row.is_failed,
    complete: (row) => row.is_complete,
  };
  const matches = (row: Row, except: CoverageFacet) =>
    (except === "status" || !filter.status || statusOf[filter.status](row)) &&
    (except === "kind" || !filter.kind || row.kind === filter.kind) &&
    (except === "country" ||
      !filter.countryIso ||
      row.country_iso === filter.countryIso.toUpperCase());
  const byCount = <Entry extends { value: string; count: number }>(entries: Entry[]) =>
    entries
      .filter((entry) => entry.count > 0)
      .sort((left, right) => right.count - left.count || left.value.localeCompare(right.value));
  const sum = (rows: Row[]) => rows.reduce((total, row) => total + row.count, 0);
  const countries = new Map<string, { value: string; label: string | null; count: number }>();
  for (const row of result.rows.filter((entry) => matches(entry, "country"))) {
    const seen = countries.get(row.country_iso);
    countries.set(row.country_iso, {
      value: row.country_iso,
      label: row.country_label,
      count: (seen?.count ?? 0) + row.count,
    });
  }
  return {
    totalAll: sum(result.rows),
    status: byCount(
      (["missing", "failed", "complete"] as const).map((value) => ({
        value,
        count: sum(result.rows.filter((row) => matches(row, "status") && statusOf[value](row))),
      })),
    ),
    kind: byCount(
      (["club", "national_team"] as const).map((value) => ({
        value,
        count: sum(result.rows.filter((row) => matches(row, "kind") && row.kind === value)),
      })),
    ),
    country: byCount([...countries.values()]),
  };
}

export async function clubsOverviewPage(
  db: Queryable,
  filter: ClubOverviewFilter & { limit: number; offset: number },
): Promise<{ rows: ClubCoverageRow[]; total: number }> {
  const page = await clubsOverviewWithTotal(db, filter);
  if (page.rows.length === 0 && filter.offset > 0) {
    // Past the last row the page holds no total; read it from the first row instead.
    const first = await clubsOverviewWithTotal(db, { ...filter, limit: 1, offset: 0 });
    return { rows: [], total: first.total };
  }
  return page;
}

async function clubsOverviewWithTotal(
  db: Queryable,
  filter: ClubOverviewFilter,
): Promise<{ rows: ClubCoverageRow[]; total: number }> {
  const result = await db.query<{
    total: number;
    organization_id: string;
    kind: string;
    name: string | null;
    country_iso: string | null;
    kits: number;
    expected: number;
    fetched: number;
    validated: number;
    failed: number;
    pending: number;
    last_scraped_at: Date | null;
    seasons_missing: string[] | null;
  }>(
    `${coverageOrgsCte({ competition: "$2", from: "$3", to: "$4" })}
     SELECT o.id AS organization_id, o.kind, ${ORG_NAME_SQL} AS name, o.country_iso,
            o.kits, o.expected, o.fetched, o.validated, o.failed, o.pending, o.last_scraped_at,
            o.seasons_missing, count(*) OVER ()::int AS total
     FROM orgs o
     WHERE ($1::text IS NULL OR o.country_iso = upper($1))
       AND ($5::text IS NULL OR o.kind = $5)
       AND ($6::text IS NULL
            OR ($6 = 'missing' AND o.is_missing)
            OR ($6 = 'failed' AND o.is_failed)
            OR ($6 = 'complete' AND o.is_complete))
     ORDER BY name NULLS LAST, o.id
     LIMIT $7 OFFSET $8`,
    [
      filter.countryIso ?? null,
      filter.competitionId ?? null,
      seasonParam(filter.seasonFrom),
      seasonParam(filter.seasonTo),
      filter.kind ?? null,
      filter.status ?? null,
      Math.min(Math.max(filter.limit ?? 100, 1), 1000),
      Math.max(filter.offset ?? 0, 0),
    ],
  );
  const rows = result.rows.map((row) => ({
    organizationId: row.organization_id,
    kind: row.kind,
    name: row.name,
    countryIso: row.country_iso,
    kitsInMasterData: row.kits,
    urlsExpected: row.expected,
    urlsFetched: row.fetched,
    urlsValidated: row.validated,
    urlsFailed: row.failed,
    urlsPending: row.pending,
    lastScrapedAt: row.last_scraped_at?.toISOString() ?? null,
    seasonsMissing: row.seasons_missing ?? [],
  }));
  return { rows, total: result.rows[0]?.total ?? 0 };
}

/** A kit has an image when one has been fetched to our storage or a photo is stored for it. */
const KIT_HAS_IMAGE_SQL = `(
  EXISTS (SELECT 1 FROM kit_image ki WHERE ki.kit_id = k.id AND ki.object_key IS NOT NULL)
  OR EXISTS (SELECT 1 FROM kit_photo kp WHERE kp.kit_id = k.id))`;

/** Kits with an image per organization, within the season bounds. */
export async function kitsWithImageByOrganization(
  db: Queryable,
  organizationIds: string[],
  bounds: { seasonFrom?: string; seasonTo?: string },
): Promise<Map<string, number>> {
  if (organizationIds.length === 0) {
    return new Map();
  }
  const result = await db.query<{ organization_id: string; kits: number }>(
    `SELECT os.organization_id, count(*)::int AS kits
     FROM kit k
     JOIN organization_season os ON os.id = k.organization_season_id
     JOIN canonical_season cs ON cs.id = os.season_id
     WHERE os.organization_id = ANY($1::uuid[])
       AND ($2::text IS NULL OR cs.starts_on >= (SELECT starts_on FROM canonical_season WHERE label = $2))
       AND ($3::text IS NULL OR cs.starts_on <= (SELECT starts_on FROM canonical_season WHERE label = $3))
       AND ${KIT_HAS_IMAGE_SQL}
     GROUP BY os.organization_id`,
    [organizationIds, seasonParam(bounds.seasonFrom), seasonParam(bounds.seasonTo)],
  );
  return new Map(result.rows.map((row) => [row.organization_id, row.kits]));
}

/** Kits with an image per season label, for one organization. */
export async function kitsWithImageBySeason(
  db: Queryable,
  organizationId: string,
): Promise<Map<string, number>> {
  const result = await db.query<{ label: string; kits: number }>(
    `SELECT cs.label, count(*)::int AS kits
     FROM kit k
     JOIN organization_season os ON os.id = k.organization_season_id
     JOIN canonical_season cs ON cs.id = os.season_id
     WHERE os.organization_id = $1 AND ${KIT_HAS_IMAGE_SQL}
     GROUP BY cs.label`,
    [organizationId],
  );
  return new Map(result.rows.map((row) => [row.label, row.kits]));
}

/** The source values a mapping can be made for (ticket 39). */
export const MAPPING_KINDS = ["competition", "manufacturer"] as const;
export type MappingKind = (typeof MAPPING_KINDS)[number];
export type MappingView = "unmapped" | "mapped" | "dropped";

export type MappingRow = {
  kind: MappingKind;
  /** The key a mapping is stored under: the FKA id, or `name:` and the lower-case name. */
  key: string;
  name: string | null;
  fkaId: string | null;
  pages: number;
  openIssues: number;
  mapsTo: { id: string; name: string | null } | null;
  dropped: boolean;
};

/** Every value an issue names joined with every stored mapping; `joined` is what the lists read. */
const MAPPING_CTE = `WITH named AS (
       SELECT CASE i.code WHEN 'unmapped_competition' THEN 'competition' ELSE 'manufacturer' END AS kind,
              COALESCE(NULLIF(i.details->>'fkaId', ''), 'name:' || lower(i.details->>'name')) AS key,
              i.details->>'name' AS name, i.source_url_id, i.resolved_at
       FROM ingest_issue i
       WHERE i.code IN ('unmapped_competition', 'unmapped_manufacturer') AND i.details ? 'name'
     ),
     seen AS (
       SELECT kind, key, min(name) AS name,
              count(DISTINCT source_url_id)::int AS pages,
              count(*) FILTER (WHERE resolved_at IS NULL)::int AS open_issues
       FROM named GROUP BY kind, key
     ),
     stored AS (
       SELECT entity_kind AS kind, external_id AS key, internal_id, dropped
       FROM external_ref
       WHERE source = 'fka' AND entity_kind IN ('competition', 'manufacturer')
     ),
     joined AS (
       SELECT COALESCE(s.kind, r.kind) AS kind, COALESCE(s.key, r.key) AS key, s.name,
              COALESCE(s.pages, 0) AS pages, COALESCE(s.open_issues, 0) AS open_issues,
              r.internal_id, r.dropped, (r.key IS NOT NULL) AS is_stored
       FROM seen s FULL JOIN stored r ON r.kind = s.kind AND r.key = s.key
     )`;

/** Which view a joined value is in, or null when it is in none (unstored, nothing waits on it). */
const MAPPING_VIEW_SQL = `CASE
  WHEN NOT j.is_stored AND j.open_issues > 0 THEN 'unmapped'
  WHEN j.is_stored AND NOT j.dropped THEN 'mapped'
  WHEN j.is_stored AND j.dropped THEN 'dropped'
END`;

export type MappingCounts = {
  /** Values in each view, under the kind filter. */
  views: Record<MappingView, number>;
  /** Values of each kind in the view, without the kind filter; kinds with none are left out. */
  kinds: { value: MappingKind; count: number }[];
};

/** How many values each view and each kind holds (ticket 47): one grouped read. */
export async function countMappings(
  db: Queryable,
  filter: { kind?: MappingKind; view: MappingView },
): Promise<MappingCounts> {
  const result = await db.query<{ view: MappingView; kind: MappingKind; count: number }>(
    `${MAPPING_CTE}
     SELECT ${MAPPING_VIEW_SQL} AS view, j.kind, count(*)::int AS count
     FROM joined j
     WHERE ${MAPPING_VIEW_SQL} IS NOT NULL
     GROUP BY 1, 2`,
  );
  const views: Record<MappingView, number> = { unmapped: 0, mapped: 0, dropped: 0 };
  for (const row of result.rows) {
    if (!filter.kind || row.kind === filter.kind) {
      views[row.view] += row.count;
    }
  }
  const kinds = MAPPING_KINDS.flatMap((kind) => {
    const count = result.rows.find((row) => row.view === filter.view && row.kind === kind)?.count;
    return count ? [{ value: kind, count }] : [];
  });
  return { views, kinds };
}

/**
 * Every competition and manufacturer value the ingest could not map, and every stored mapping,
 * with how many source pages carry it (the pages of the issues that name it). Unmapped means an
 * issue still waits on it and no mapping is stored; Mapped and Dropped are the stored mappings.
 */
export async function listMappings(
  db: Queryable,
  filter: { kind?: MappingKind; view: MappingView; limit: number; offset: number },
): Promise<{ rows: MappingRow[]; total: number }> {
  const result = await db.query<{
    kind: MappingKind;
    key: string;
    name: string | null;
    pages: number;
    open_issues: number;
    internal_id: string | null;
    target_name: string | null;
    dropped: boolean | null;
    total: number;
  }>(
    `${MAPPING_CTE}
     SELECT j.kind, j.key, j.name, j.pages, j.open_issues, j.internal_id, j.dropped,
            CASE j.kind
              WHEN 'competition' THEN (SELECT c.name FROM competition c WHERE c.id = j.internal_id)
              ELSE (SELECT cl.text FROM catalog_label cl
                    WHERE cl.entity_type = 'manufacturer' AND cl.entity_id = j.internal_id
                      AND cl.kind = 'label'
                    ORDER BY CASE cl.locale WHEN 'en' THEN 0 WHEN 'mul' THEN 1 ELSE 2 END LIMIT 1)
            END AS target_name,
            count(*) OVER ()::int AS total
     FROM joined j
     WHERE ($1::text IS NULL OR j.kind = $1)
       AND ${MAPPING_VIEW_SQL} = $2::text
     ORDER BY j.pages DESC, j.name NULLS LAST, j.key
     LIMIT $3 OFFSET $4`,
    [filter.kind ?? null, filter.view, filter.limit, filter.offset],
  );
  return {
    total: result.rows[0]?.total ?? 0,
    rows: result.rows.map((row) => ({
      kind: row.kind,
      key: row.key,
      name: row.name,
      fkaId: row.key.startsWith("name:") ? null : row.key,
      pages: row.pages,
      openIssues: row.open_issues,
      mapsTo: row.internal_id ? { id: row.internal_id, name: row.target_name } : null,
      dropped: row.dropped === true,
    })),
  };
}

/** The same numbers for one organization, split per season. Null if the organization does not exist. */
export async function clubDetail(
  db: Queryable,
  organizationId: string,
): Promise<{ organization: Record<string, unknown>; seasons: Record<string, unknown>[] } | null> {
  const org = await db.query(
    `SELECT o.id AS "organizationId", o.kind, ${ORG_NAME_SQL} AS name, c.iso3166 AS "countryIso",
            COALESCE(cp.fka_team_slug, np.fka_team_slug) AS "fkaTeamSlug"
     FROM organization o JOIN country c ON c.id = o.country_id
     LEFT JOIN club_profile cp ON cp.organization_id = o.id
     LEFT JOIN national_team_profile np ON np.organization_id = o.id
     WHERE o.id = $1`,
    [organizationId],
  );
  if (!org.rows[0]) {
    return null;
  }
  const seasons = await db.query(
    `SELECT cs.label AS season,
            (SELECT count(*)::int FROM kit k WHERE k.organization_season_id = os.id) AS "kitsInMasterData",
            count(su.id)::int AS "urlsExpected",
            count(su.id) FILTER (WHERE su.status = 'fetched')::int AS "urlsFetched",
            count(su.id) FILTER (WHERE m.match_status = 'kit_linked')::int AS "urlsValidated",
            count(su.id) FILTER (WHERE su.status IN ('failed', 'blocked'))::int AS "urlsFailed",
            max(su.last_fetched_ok_at) AS "lastScrapedAt",
            COALESCE((SELECT jsonb_agg(DISTINCT c.name) FROM team t
              JOIN competition_season x ON x.id = t.competition_season_id
              JOIN competition c ON c.id = x.competition_id
              WHERE t.organization_id = os.organization_id AND x.season_id = os.season_id), '[]'::jsonb) AS competitions
     FROM organization_season os
     JOIN canonical_season cs ON cs.id = os.season_id
     LEFT JOIN source_url_match m ON m.organization_season_id = os.id
     LEFT JOIN source_url su ON su.id = m.source_url_id AND su.item_kind IN ('kit', 'gk_kit')
     WHERE os.organization_id = $1
     GROUP BY os.id, cs.label, cs.starts_on
     ORDER BY cs.starts_on`,
    [organizationId],
  );
  return { organization: org.rows[0], seasons: seasons.rows };
}

export async function listIssues(
  db: Queryable,
  filter: {
    code?: string;
    severity?: string;
    stage?: string;
    open?: boolean;
    limit?: number;
    offset?: number;
  },
): Promise<Record<string, unknown>[]> {
  const result = await db.query(
    `SELECT i.id, i.code, i.severity, i.stage, i.field, i.message, i.details, i.occurrences,
            i.source_url_id AS "sourceUrlId", su.url, i.job_item_id AS "jobItemId",
            i.entity_kind AS "entityKind", i.entity_id AS "entityId",
            i.created_at AS "createdAt", i.last_seen_at AS "lastSeenAt",
            i.resolved_at AS "resolvedAt", i.resolved_by AS "resolvedBy", i.resolution
     FROM ingest_issue i LEFT JOIN source_url su ON su.id = i.source_url_id
     WHERE ($1::text IS NULL OR i.code = $1)
       AND ($2::text IS NULL OR i.severity = $2)
       AND ($3::text IS NULL OR i.stage = $3)
       AND ($4::boolean IS NULL OR ($4 AND i.resolved_at IS NULL) OR (NOT $4 AND i.resolved_at IS NOT NULL))
     ORDER BY i.last_seen_at DESC LIMIT $5 OFFSET $6`,
    [
      filter.code ?? null,
      filter.severity ?? null,
      filter.stage ?? null,
      filter.open ?? true,
      Math.min(Math.max(filter.limit ?? 100, 1), 1000),
      Math.max(filter.offset ?? 0, 0),
    ],
  );
  return result.rows;
}

/** One page of ingest issues for Staff in Admin, with the total and who resolved each. */
export async function listIssuesPage(
  db: Queryable,
  filter: {
    code?: string;
    severity?: string;
    stage?: string;
    open: boolean;
    limit: number;
    offset: number;
  },
): Promise<{
  rows: Array<{
    id: string;
    code: string;
    severity: string;
    stage: string;
    message: string;
    url: string | null;
    details: unknown;
    occurrences: number;
    createdAt: string;
    lastSeenAt: string;
    resolvedAt: string | null;
    resolvedBy: string | null;
    resolvedByEmail: string | null;
    resolution: string | null;
  }>;
  total: number;
}> {
  const where = `($1::text IS NULL OR i.code = $1)
       AND ($2::text IS NULL OR i.severity = $2)
       AND ($3::text IS NULL OR i.stage = $3)
       AND (($4 AND i.resolved_at IS NULL) OR (NOT $4 AND i.resolved_at IS NOT NULL))`;
  const params = [filter.code ?? null, filter.severity ?? null, filter.stage ?? null, filter.open];
  const [page, counted] = await Promise.all([
    db.query<{
      id: string;
      code: string;
      severity: string;
      stage: string;
      message: string;
      url: string | null;
      details: unknown;
      occurrences: number;
      created_at: Date;
      last_seen_at: Date;
      resolved_at: Date | null;
      resolved_by: string | null;
      resolved_by_email: string | null;
      resolution: string | null;
    }>(
      `SELECT i.id, i.code, i.severity, i.stage, i.message, su.url, i.details, i.occurrences,
              i.created_at, i.last_seen_at, i.resolved_at, i.resolved_by,
              ru.email AS resolved_by_email, i.resolution
       FROM ingest_issue i
       LEFT JOIN source_url su ON su.id = i.source_url_id
       LEFT JOIN "user" ru ON ru.id::text = i.resolved_by
       WHERE ${where}
       ORDER BY ${filter.open ? "i.last_seen_at" : "i.resolved_at"} DESC, i.id
       LIMIT $5 OFFSET $6`,
      [...params, filter.limit, filter.offset],
    ),
    db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM ingest_issue i WHERE ${where}`,
      params,
    ),
  ]);
  return {
    total: counted.rows[0]?.total ?? 0,
    rows: page.rows.map((row) => ({
      id: row.id,
      code: row.code,
      severity: row.severity,
      stage: row.stage,
      message: row.message,
      url: row.url,
      details: row.details,
      occurrences: row.occurrences,
      createdAt: row.created_at.toISOString(),
      lastSeenAt: row.last_seen_at.toISOString(),
      resolvedAt: row.resolved_at?.toISOString() ?? null,
      resolvedBy: row.resolved_by,
      resolvedByEmail: row.resolved_by_email,
      resolution: row.resolution,
    })),
  };
}

export type IssueFilter = { code?: string; severity?: string; stage?: string };
type IssueFacet = keyof IssueFilter;
const ISSUE_FACETS: readonly IssueFacet[] = ["code", "severity", "stage"];

export type IssueCounts = {
  /** Issues in Open and in Resolved, under every filter. */
  views: { open: number; resolved: number };
  /** Every issue in the view, whatever the filters. */
  totalAll: number;
  /** Each filter's values in the view under the other filters, most first; none left out. */
  facets: Record<IssueFacet, { value: string; count: number }[]>;
};

/** How many issues each view and each filter value holds (ticket 47): one grouped read. */
export async function countIssues(
  db: Queryable,
  filter: IssueFilter & { open: boolean },
): Promise<IssueCounts> {
  const result = await db.query<{
    open: boolean;
    code: string;
    severity: string;
    stage: string;
    count: number;
  }>(
    `SELECT resolved_at IS NULL AS open, code, severity, stage, count(*)::int AS count
     FROM ingest_issue GROUP BY 1, 2, 3, 4`,
  );
  const matches = (row: (typeof result.rows)[number], except?: IssueFacet) =>
    ISSUE_FACETS.every(
      (facet) => facet === except || !filter[facet] || row[facet] === filter[facet],
    );
  const views = { open: 0, resolved: 0 };
  for (const row of result.rows) {
    if (matches(row)) {
      views[row.open ? "open" : "resolved"] += row.count;
    }
  }
  const facet = (name: IssueFacet) => {
    const counts = new Map<string, number>();
    for (const row of result.rows) {
      if (row.open === filter.open && matches(row, name)) {
        counts.set(row[name], (counts.get(row[name]) ?? 0) + row.count);
      }
    }
    return [...counts]
      .map(([value, count]) => ({ value, count }))
      .sort((left, right) => right.count - left.count || left.value.localeCompare(right.value));
  };
  return {
    views,
    totalAll: result.rows
      .filter((row) => row.open === filter.open)
      .reduce((sum, row) => sum + row.count, 0),
    facets: { code: facet("code"), severity: facet("severity"), stage: facet("stage") },
  };
}

export async function issueSummary(db: Queryable): Promise<Record<string, unknown>[]> {
  const result = await db.query(
    `SELECT stage, code, severity, count(*)::int AS open
     FROM ingest_issue WHERE resolved_at IS NULL GROUP BY 1, 2, 3 ORDER BY open DESC`,
  );
  return result.rows;
}

/**
 * Marks an issue as resolved. With a mapping (e.g. a manual club mapping) an external_ref is written,
 * so that the next rerun can map automatically.
 */
export async function resolveIssue(
  db: Queryable,
  issueId: string,
  input: {
    resolvedBy: string;
    resolution: string;
    mapping?: { source: string; entityKind: string; externalId: string; internalId: string };
  },
): Promise<boolean> {
  if (input.mapping) {
    await db.query(
      `INSERT INTO external_ref (source, entity_kind, external_id, internal_id) VALUES ($1,$2,$3,$4)
       ON CONFLICT (source, entity_kind, external_id)
         DO UPDATE SET internal_id = EXCLUDED.internal_id, dropped = false`,
      [
        input.mapping.source,
        input.mapping.entityKind,
        input.mapping.externalId,
        input.mapping.internalId,
      ],
    );
  }
  const result = await db.query(
    `UPDATE ingest_issue SET resolved_at = now(), resolved_by = $2, resolution = $3
     WHERE id = $1 AND resolved_at IS NULL`,
    [issueId, input.resolvedBy, input.resolution],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function creditBudget(
  db: Queryable,
  monthlyBudget: number | null,
): Promise<Record<string, unknown>> {
  const result = await db.query<{ month: number; total: number; jobs_active: number }>(
    `SELECT
       COALESCE((SELECT sum(credits_used) FROM source_url_fetch
                 WHERE fetched_at >= date_trunc('month', now())), 0)::int AS month,
       COALESCE((SELECT sum(credits_used) FROM source_url_fetch), 0)::int AS total,
       (SELECT count(*) FROM ingest_job WHERE status IN ('queued', 'running'))::int AS jobs_active`,
  );
  const row = result.rows[0] ?? { month: 0, total: 0, jobs_active: 0 };
  return {
    creditsUsedThisMonth: row.month,
    creditsUsedTotal: row.total,
    monthlyBudget,
    creditsRemainingThisMonth:
      monthlyBudget === null ? null : Math.max(monthlyBudget - row.month, 0),
    activeJobs: row.jobs_active,
  };
}
