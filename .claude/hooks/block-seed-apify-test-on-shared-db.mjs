// Factory ratchet (KIT-34 round 6): deny @kit/seed-apify test runs that would call
// resetDatabase against the shared development DATABASE_URL on Cloud Agent VMs.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

// Only seed-apify test invocations (vitest / pnpm filter test) are gated.
const SEED_APIFY = ere(String.raw`@kit/seed-apify|seed/apify.*vitest|seed-apify.*test`);
const TEST = ere(String.raw`[[:space:]]test([[:space:]]|$)|vitest[[:space:]]+run`);

function isTestDb(url) {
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
  if (command === "" || !grep(command, SEED_APIFY) || !grep(command, TEST)) {
    return null;
  }
  const shared = env.DATABASE_URL && !isTestDb(env.DATABASE_URL);
  const testUrl = env.SEED_APIFY_TEST_DATABASE_URL;
  if (shared && (!testUrl || !isTestDb(testUrl))) {
    return "BLOCKED: @kit/seed-apify tests must not run while DATABASE_URL points at the shared development Postgres. Set SEED_APIFY_TEST_DATABASE_URL to a disposable test database (localhost/*test*) or run tests only in CI.";
  }
  return null;
}
