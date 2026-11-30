/** The small slice of pg we use. Both Pool and PoolClient satisfy it. */
export interface Queryable {
  query<R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: R[]; rowCount: number | null }>;
}

/** A connection that can run a transaction (PoolClient). */
export interface TransactionClient extends Queryable {
  release?: () => void;
}

export interface ConnectionSource extends Queryable {
  connect(): Promise<TransactionClient & { release: () => void }>;
}

/** First row of a RETURNING/SELECT that must always yield one; throws otherwise. */
export function requireRow<T>(rows: T[], what: string): T {
  const row = rows[0];
  if (row === undefined) {
    throw new Error(`Expected a ${what} row`);
  }
  return row;
}

/** Runs fn in one transaction. Rolls back and rethrows on error. */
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
 * Remote Postgres requires TLS (same rule as @kit/db). If a remote URL has no sslmode,
 * sslmode=require is added. Used by the scripts and the worker; the URL is never logged.
 */
export function withTlsDefault(connectionString: string): string {
  try {
    const url = new URL(connectionString.replace(/^postgres:/, "postgresql:"));
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || url.searchParams.has("sslmode")) {
      return connectionString;
    }
    // Same rule as seed:bulk for the CX33 lanes: encrypted connection with libpq semantics
    // (otherwise node-pg treats "require" as verify-full and rejects the host's certificate).
    url.searchParams.set("sslmode", "require");
    url.searchParams.set("uselibpqcompat", "true");
    return url.toString();
  } catch {
    return connectionString;
  }
}
