import type { Queryable } from "./db.js";

/**
 * The spellings a page address may be registered under: https, with and without "www.", the path in
 * lower case with one slash at each end, without query or fragment. Empty for text that is no
 * address.
 */
function addressSpellings(input: string): string[] {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return [];
  }
  const host = url.hostname.replace(/^www\./, "");
  const path = url.pathname.toLowerCase().replace(/^\/+|\/+$/g, "");
  return [`https://www.${host}/${path}/`, `https://${host}/${path}/`];
}

/**
 * Finds the registered page behind a given address and marks it as seen. Null when no page is
 * registered under it: only the code that knows a source can register one.
 */
export async function touchRegisteredUrl(db: Queryable, input: string): Promise<string | null> {
  const spellings = addressSpellings(input);
  if (spellings.length === 0) {
    return null;
  }
  // Naming every source lets the lookup use the unique (source, url) index.
  const result = await db.query<{ id: string }>(
    `UPDATE source_url SET last_seen_in_sitemap_at = now(), updated_at = now()
     WHERE source = ANY(enum_range(NULL::ingest_source)) AND url = ANY($1::text[])
     RETURNING id`,
    [spellings],
  );
  return result.rows[0]?.id ?? null;
}
