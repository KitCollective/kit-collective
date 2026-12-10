// Factory ratchet (KIT-16): deny development-lane seed runs against substitute Postgres.
// Prevents proof runs landing on localhost / kit_test when AC requires real development DATABASE_URL.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

// Only seed CLI / MCP invocations are gated (not unit tests with SEED_APIFY_FIXTURE).
const SEED = ere(
  String.raw`seed/apify/dist/cli\.js|seed/fkapi/dist/cli\.js|@kit/seed-apify|seed-apify|seed_fk|seed_apify`,
);
// Fixture / recording modes are hermetic by design — not development proof runs.
const HERMETIC = ere(String.raw`SEED_APIFY_FIXTURE=|SEED_KADER_HTML=`);
// Explicit staging lane uses a different env var contract.
const STAGING = ere(String.raw`(^|[[:space:]])staging([[:space:]]|$)`);
// Inline override to a substitute host in the same shell command.
const INLINE = ere(
  String.raw`DATABASE_URL=(postgresql|postgres)://[^[:space:]]*(localhost|127\.0\.0\.1|kit_test)`,
);
// Spinning up throwaway Postgres then seeding in one command.
const DOCKER = ere(String.raw`docker[[:space:]]+run.*postgres`);
const SEED_CLI = ere(String.raw`seed/apify/dist/cli\.js|seed/fkapi/dist/cli\.js`);

function isSubstitute(url) {
  try {
    const u = new URL(url.replace(/^postgres:/, "postgresql:"));
    const host = (u.hostname || "").toLowerCase();
    const db = (u.pathname || "").replace(/^\//, "").toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".local") ||
      db.includes("test") ||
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
  if (command === "" || !grep(command, SEED) || grep(command, HERMETIC) || grep(command, STAGING)) {
    return null;
  }
  if (grep(command, INLINE)) {
    return "BLOCKED: development seed proof must use the real development DATABASE_URL from the environment — not an inline localhost/kit_test override.";
  }
  if (grep(command, DOCKER) && grep(command, SEED_CLI)) {
    return "BLOCKED: do not pair docker postgres with a seed proof run. Use the lane DATABASE_URL from the agent environment.";
  }
  if (env.DATABASE_URL && isSubstitute(env.DATABASE_URL)) {
    return "BLOCKED: DATABASE_URL points at a substitute/local database. Development seed proof runs must use the real CX33 development Postgres from the agent environment.";
  }
  return null;
}
