/**
 * One Postgres database per Vitest worker, so test files run in parallel although every file
 * resets its database. The names derive from API_TEST_DATABASE_URL, so whatever points the suite
 * at its own server or database (CI, the per-issue Postgres) keeps doing so.
 */
export const DEFAULT_API_TEST_DATABASE_URL = "postgresql://kit:kit@localhost:5432/kit_api_test";

export function workerDatabaseUrl(baseUrl: string, workerId: string | number): string {
  const url = new URL(baseUrl);
  url.pathname = `${url.pathname}_w${workerId}`;
  return url.toString();
}
