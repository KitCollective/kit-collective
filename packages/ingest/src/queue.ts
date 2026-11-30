import type { Queryable } from "./db.js";

/**
 * The Postgres queue. The two logical queues are item statuses in ingest_job_item:
 *   ingest.fetch = status 'pending'  (jobs in mode fetch)
 *   ingest.parse = status 'fetched'  (all modes; reparse/revalidate start here)
 * Items are locked with FOR UPDATE SKIP LOCKED, so several workers can run side by side.
 */
export const FETCH_QUEUE = "ingest.fetch";
export const PARSE_QUEUE = "ingest.parse";
export const FETCH_BATCH_SIZE = 25;
/** Items locked longer than this count as abandoned (the worker died) and are released. */
export const STALE_LOCK_MINUTES = 15;

export type ClaimedFetchItem = {
  id: string;
  sourceUrlId: string;
  url: string;
  attempts: number;
};

export type FetchClaim = {
  jobId: string;
  maxCredits: number | null;
  creditsUsed: number;
  items: ClaimedFetchItem[];
};

/** Finds the oldest active fetch job with pending items and locks up to `size` of them. */
export async function claimFetchBatch(
  db: Queryable,
  workerId: string,
  size: number = FETCH_BATCH_SIZE,
): Promise<FetchClaim | { jobId: string; capReached: true } | null> {
  const job = await db.query<{ id: string; max_credits: number | null; credits_used: number }>(
    `SELECT j.id, j.max_credits, j.credits_used FROM ingest_job j
     WHERE j.status IN ('queued', 'running') AND j.mode = 'fetch'
       AND EXISTS (SELECT 1 FROM ingest_job_item i WHERE i.job_id = j.id AND i.status = 'pending'
                   AND (i.next_attempt_at IS NULL OR i.next_attempt_at <= now()))
     ORDER BY j.created_at LIMIT 1`,
  );
  const row = job.rows[0];
  if (!row) {
    return null;
  }
  let limit = size;
  if (row.max_credits !== null) {
    const remaining = row.max_credits - row.credits_used;
    if (remaining <= 0) {
      return { jobId: row.id, capReached: true };
    }
    limit = Math.min(limit, remaining);
  }
  const claimed = await db.query<{
    id: string;
    source_url_id: string;
    url: string;
    attempts: number;
  }>(
    `WITH picked AS (
       SELECT i.id FROM ingest_job_item i
       WHERE i.job_id = $1 AND i.status = 'pending'
         AND (i.next_attempt_at IS NULL OR i.next_attempt_at <= now())
       ORDER BY i.created_at, i.id
       LIMIT $2
       FOR UPDATE SKIP LOCKED
     )
     UPDATE ingest_job_item i SET status = 'fetching', locked_by = $3, locked_at = now(),
            attempts = i.attempts + 1, updated_at = now()
     FROM picked, source_url su
     WHERE i.id = picked.id AND su.id = i.source_url_id
     RETURNING i.id, i.source_url_id, su.url, i.attempts`,
    [row.id, limit, workerId],
  );
  if (claimed.rows.length === 0) {
    return null;
  }
  await db.query(
    `UPDATE ingest_job SET status = 'running', started_at = COALESCE(started_at, now()), updated_at = now()
     WHERE id = $1 AND status = 'queued'`,
    [row.id],
  );
  return {
    jobId: row.id,
    maxCredits: row.max_credits,
    creditsUsed: row.credits_used,
    items: claimed.rows.map((r) => ({
      id: r.id,
      sourceUrlId: r.source_url_id,
      url: r.url,
      attempts: r.attempts,
    })),
  };
}

export type ClaimedParseItem = {
  id: string;
  jobId: string;
  jobMode: "fetch" | "reparse" | "revalidate";
  sourceUrlId: string;
  rawPageId: string;
};

export async function claimParseBatch(
  db: Queryable,
  workerId: string,
  size = 25,
): Promise<ClaimedParseItem[]> {
  const claimed = await db.query<{
    id: string;
    job_id: string;
    mode: "fetch" | "reparse" | "revalidate";
    source_url_id: string;
    raw_page_id: string;
  }>(
    `WITH picked AS (
       SELECT i.id FROM ingest_job_item i
       JOIN ingest_job j ON j.id = i.job_id
       WHERE i.status = 'fetched' AND i.raw_page_id IS NOT NULL
         AND j.status IN ('queued', 'running', 'paused_blocked')
       ORDER BY i.updated_at, i.id
       LIMIT $1
       FOR UPDATE OF i SKIP LOCKED
     )
     UPDATE ingest_job_item i SET status = 'parsing', locked_by = $2, locked_at = now(), updated_at = now()
     FROM picked, ingest_job j
     WHERE i.id = picked.id AND j.id = i.job_id
     RETURNING i.id, i.job_id, j.mode, i.source_url_id, i.raw_page_id`,
    [size, workerId],
  );
  if (claimed.rows.length > 0) {
    await db.query(
      `UPDATE ingest_job SET status = 'running', started_at = COALESCE(started_at, now()), updated_at = now()
       WHERE id = ANY($1::uuid[]) AND status = 'queued'`,
      [[...new Set(claimed.rows.map((r) => r.job_id))]],
    );
  }
  return claimed.rows.map((r) => ({
    id: r.id,
    jobId: r.job_id,
    jobMode: r.mode,
    sourceUrlId: r.source_url_id,
    rawPageId: r.raw_page_id,
  }));
}

/** Releases items that a dead worker left locked. */
export async function releaseStaleLocks(db: Queryable): Promise<number> {
  const result = await db.query(
    `UPDATE ingest_job_item SET
       status = CASE WHEN status = 'fetching' THEN 'pending'::ingest_item_status
                     ELSE 'fetched'::ingest_item_status END,
       locked_by = NULL, locked_at = NULL, updated_at = now()
     WHERE status IN ('fetching', 'parsing')
       AND locked_at < now() - make_interval(mins => $1)`,
    [STALE_LOCK_MINUTES],
  );
  return result.rowCount ?? 0;
}
