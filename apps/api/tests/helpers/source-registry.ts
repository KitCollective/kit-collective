import type { createDb } from "@kit/db";

type Pool = ReturnType<typeof createDb>["pool"];

/**
 * A registered kit page waiting to be fetched, written as a row: the API reads the registry and
 * has no code of its own that fills it. The page's id is the number its address ends in.
 */
export async function registerPage(pool: Pool, url: string): Promise<string> {
  const slug = new URL(url).pathname.replaceAll("/", "");
  const externalId = slug.slice(slug.lastIndexOf("-") + 1);
  const result = await pool.query<{ id: string }>(
    `INSERT INTO source_url (source, external_id, url, slug, slug_stem, item_kind)
     VALUES ('fka', $1, $2, $3, $4, 'kit') RETURNING id`,
    [externalId, url, slug, slug.slice(0, -externalId.length - 1)],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new Error(`No source_url row for ${url}`);
  }
  return id;
}

/** Maps a registered page to a club's season, so a job scoped to the club takes it. */
export async function matchPageToSeason(
  pool: Pool,
  page: { sourceUrlId: string; organizationId: string; organizationSeasonId: string },
): Promise<void> {
  await pool.query(
    `INSERT INTO source_url_match
       (source_url_id, organization_id, organization_season_id, match_status, match_method)
     VALUES ($1, $2, $3, 'season_matched', 'csv_import')`,
    [page.sourceUrlId, page.organizationId, page.organizationSeasonId],
  );
}
