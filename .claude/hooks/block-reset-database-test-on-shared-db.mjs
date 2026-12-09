// Factory ratchet (KIT-73, tightened KIT-211): deny test runs that would DROP /
// resetDatabase while DATABASE_URL points at the shared development Postgres.
// Unfiltered `pnpm test` is also gated — matching only @kit/db in the command
// string missed repo-root turbo graphs (KIT-211).
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

const TEST = ere(
  String.raw`[[:space:]]test([[:space:]]|$)|vitest[[:space:]]+run|turbo[[:space:]]+run[[:space:]]+test|turbo[[:space:]]+test`,
);
const REPO_TEST = ere(
  String.raw`(^|[[:space:]])(pnpm|npm|yarn)[[:space:]]+(run[[:space:]]+)?test([[:space:]]|$)`,
);
const TURBO_TEST = ere(String.raw`turbo[[:space:]]+(run[[:space:]]+)?test`);
const FILTER = ere(String.raw`--filter`);

// Each package whose tests reset a database, the dedicated test URL it needs, and its reason.
const PACKAGES = [
  [
    ere(String.raw`@kit/seed-fkapi|seed/fkapi`),
    "SEED_FKAPI_TEST_DATABASE_URL",
    "BLOCKED: FK seed tests must not run while DATABASE_URL points at the shared development Postgres. Set SEED_FKAPI_TEST_DATABASE_URL to localhost/*test* (never the lane URL).",
  ],
  [
    ere(String.raw`@kit/seed-apify|seed/apify`),
    "SEED_APIFY_TEST_DATABASE_URL",
    "BLOCKED: @kit/seed-apify tests must not run while DATABASE_URL points at the shared development Postgres. Set SEED_APIFY_TEST_DATABASE_URL to localhost/*test* (never the lane URL).",
  ],
  [
    ere(String.raw`@kit/db|packages/db`),
    "KIT_DB_TEST_DATABASE_URL",
    "BLOCKED: @kit/db tests must not run while DATABASE_URL points at the shared development Postgres. Set KIT_DB_TEST_DATABASE_URL to localhost/*test* (never the lane URL).",
  ],
  [
    ere(String.raw`@kit/api([^a-zA-Z-]|$)|apps/api`),
    "API_TEST_DATABASE_URL",
    "BLOCKED: @kit/api tests must not run while DATABASE_URL points at the shared development Postgres. Set API_TEST_DATABASE_URL to localhost/*test* (never the lane URL).",
  ],
];

function isTestDbUrl(url) {
  try {
    const u = new URL(url.replace(/^postgres:/, "postgresql:"));
    const host = (u.hostname || "").toLowerCase();
    const db = (u.pathname || "").replace(/^\//, "").toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".local") ||
      db.includes("test") ||
      db.endsWith("_test") ||
      db === "kit_test"
    );
  } catch {
    return false;
  }
}

/**
 * @param {string} reading the hook payload
 * @param {{ env: Record<string, string | undefined> }} context
 * @returns {string | null} the reason it denies
 */
export function judge(reading, { env }) {
  const command = commandOf(reading);
  if (command === "" || !grep(command, TEST)) {
    return null;
  }
  // Lane DATABASE_URL is injected. Only allow if the command cannot reset lane Postgres, or a
  // dedicated disposable test URL is set for the packages in play.
  if (!env.DATABASE_URL || isTestDbUrl(env.DATABASE_URL)) {
    return null;
  }
  const unfiltered =
    (grep(command, REPO_TEST) || grep(command, TURBO_TEST)) && !grep(command, FILTER);
  for (const [mentioned, name, reason] of PACKAGES) {
    const needed = unfiltered || grep(command, mentioned);
    if (needed && !(env[name] && isTestDbUrl(env[name]))) {
      return reason;
    }
  }
  return null;
}
