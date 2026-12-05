import type { ConnectionSource } from "@kit/ingest-core";
import type { DbToken } from "../db/db.module.js";

export const INGEST_POOL = Symbol("INGEST_POOL");

/** The ingest package works directly with the pg pool behind Drizzle (transactions per page/job). */
export function ingestPoolFrom(db: DbToken): ConnectionSource {
  return db.$client;
}
