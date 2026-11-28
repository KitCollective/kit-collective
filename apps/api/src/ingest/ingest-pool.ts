import type { ConnectionSource } from "@kit/ingest";
import type { DbToken } from "../db/db.module.js";

export const INGEST_POOL = Symbol("INGEST_POOL");

/** Ingest-pakken arbejder direkte med pg-poolen bag Drizzle (transaktioner pr. side/job). */
export function ingestPoolFrom(db: DbToken): ConnectionSource {
  return db.$client as unknown as ConnectionSource;
}
