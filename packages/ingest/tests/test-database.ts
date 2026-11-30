import path from "node:path";
import { fileURLToPath } from "node:url";
import { resetDatabase } from "@kit/db";
import { Pool } from "pg";

// Same throwaway database as @kit/db in CI (turbo runs the packages one after another).
const DEFAULT_URL = "postgresql://kit:kit@localhost:5432/kit_test";

/** Only a local/throwaway test database — never the shared DATABASE_URL. */
export function ingestTestDatabaseUrl(): string {
  const url =
    process.env.KIT_INGEST_TEST_DATABASE_URL ?? process.env.KIT_DB_TEST_DATABASE_URL ?? DEFAULT_URL;
  const parsed = new URL(url.replace(/^postgres:/, "postgresql:"));
  const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
  if (!local && !parsed.pathname.includes("test")) {
    throw new Error("KIT_INGEST_TEST_DATABASE_URL must be a local or *test* database.");
  }
  return url;
}

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../db/migrations",
);

export async function freshDatabase(): Promise<Pool> {
  const url = ingestTestDatabaseUrl();
  await resetDatabase(url, migrationsFolder);
  return new Pool({ connectionString: url });
}
