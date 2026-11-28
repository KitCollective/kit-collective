/** Det lille udsnit af pg, vi bruger. Både Pool og PoolClient opfylder det. */
export interface Queryable {
  query<R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: R[]; rowCount: number | null }>;
}

/** En forbindelse, der kan køre en transaktion (PoolClient). */
export interface TransactionClient extends Queryable {
  release?: () => void;
}

export interface ConnectionSource extends Queryable {
  connect(): Promise<TransactionClient & { release: () => void }>;
}

/** Første række fra en RETURNING/SELECT, der altid skal give en; kaster ellers. */
export function requireRow<T>(rows: T[], what: string): T {
  const row = rows[0];
  if (row === undefined) {
    throw new Error(`Expected a ${what} row`);
  }
  return row;
}

/** Kører fn i én transaktion. Ruller tilbage og kaster videre ved fejl. */
export async function inTransaction<T>(
  source: ConnectionSource,
  fn: (client: TransactionClient) => Promise<T>,
): Promise<T> {
  const client = await source.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Remote Postgres kræver TLS (samme regel som @kit/db). Mangler sslmode i en remote URL, tilføjes
 * sslmode=require. Bruges af scripts og worker; URL'en logges aldrig.
 */
export function withTlsDefault(connectionString: string): string {
  try {
    const url = new URL(connectionString.replace(/^postgres:/, "postgresql:"));
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || url.searchParams.has("sslmode")) {
      return connectionString;
    }
    // Samme regel som seed:bulk for CX33-lanes: krypteret forbindelse med libpq-semantik
    // (node-pg behandler ellers "require" som verify-full og afviser værtens certifikat).
    url.searchParams.set("sslmode", "require");
    url.searchParams.set("uselibpqcompat", "true");
    return url.toString();
  } catch {
    return connectionString;
  }
}
