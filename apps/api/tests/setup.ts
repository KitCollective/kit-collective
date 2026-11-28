import { DEFAULT_API_TEST_DATABASE_URL, workerDatabaseUrl } from "./helpers/worker-database.js";

/**
 * Test-only Better Auth defaults so AppModule suites boot without a local .env.
 * Production code still fails fast via requireBetterAuthSecret / requireBetterAuthUrl.
 */

// Each worker owns a database (see helpers/worker-database.ts). Set before the test file loads,
// because the files read API_TEST_DATABASE_URL at module level. The base is kept aside: this
// setup runs again for every file in the same process.
process.env.API_TEST_DATABASE_BASE_URL ??=
  process.env.API_TEST_DATABASE_URL ?? DEFAULT_API_TEST_DATABASE_URL;
process.env.API_TEST_DATABASE_URL = workerDatabaseUrl(
  process.env.API_TEST_DATABASE_BASE_URL,
  process.env.VITEST_POOL_ID ?? "1",
);

if (!process.env.BETTER_AUTH_SECRET?.trim()) {
  process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-not-for-production";
}
if (!process.env.BETTER_AUTH_URL?.trim()) {
  process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
}
if (!process.env.JWT_SECRET?.trim()) {
  process.env.JWT_SECRET = "test-jwt-secret";
}
if (!process.env.SENTINEL_ADAPTER?.trim()) {
  process.env.SENTINEL_ADAPTER = "fake";
}
