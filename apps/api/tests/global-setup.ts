import { createDb } from "@kit/db";
import type { TestProject } from "vitest/node";
import { DEFAULT_API_TEST_DATABASE_URL, workerDatabaseUrl } from "./helpers/worker-database.js";

const DUPLICATE_DATABASE = "42P04";

/** Creates the databases the workers will use. Tests reset their contents themselves. */
export default async function createWorkerDatabases(project: TestProject): Promise<void> {
  const baseUrl = process.env.API_TEST_DATABASE_URL ?? DEFAULT_API_TEST_DATABASE_URL;
  const workers = project.config.poolOptions?.forks?.maxForks;
  const count = typeof workers === "number" ? workers : 1;
  const maintenanceUrl = new URL(baseUrl);
  maintenanceUrl.pathname = "/postgres";
  const { pool } = createDb(maintenanceUrl.toString());
  try {
    for (let id = 1; id <= count; id += 1) {
      const name = new URL(workerDatabaseUrl(baseUrl, id)).pathname.slice(1);
      try {
        await pool.query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`);
      } catch (error) {
        // SAFETY: only the optional `code` is read, and anything but that exact code rethrows.
        if ((error as { code?: string }).code !== DUPLICATE_DATABASE) {
          throw error;
        }
      }
    }
  } finally {
    await pool.end();
  }
}
