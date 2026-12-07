import type { Queryable } from "./db.js";

/** Resets the attempts for images without a file so they are fetched again (all, or one job's only). */
export async function retryFailedImages(db: Queryable, jobId?: string): Promise<number> {
  const result = await db.query(
    `UPDATE kit_image ki SET fetch_attempts = 0, last_attempt_at = NULL
     WHERE ki.object_key IS NULL AND ki.fetch_attempts > 0
       AND ($1::uuid IS NULL OR ki.source_url_id IN (SELECT source_url_id FROM ingest_job_item WHERE job_id = $1))`,
    [jobId ?? null],
  );
  return result.rowCount ?? 0;
}
