import type { Queryable } from "./db.js";
import type { FetchLike } from "./firecrawl-client.js";
import { SIGNATURE_HEADER, signatureHeaderValue, TIMESTAMP_HEADER } from "./hmac.js";

export type WebhookEvent = "job.completed" | "job.failed" | "job.blocked";
export const MAX_WEBHOOK_ATTEMPTS = 8;

/**
 * Lægger en webhook i kø for et job (højst én pr. job og event). Callback-URL'en er jobbets egen
 * eller INGEST_WEBHOOK_URL. Uden nogen URL sendes intet.
 */
export async function enqueueWebhook(
  db: Queryable,
  jobId: string,
  event: WebhookEvent,
  defaultUrl: string | null,
): Promise<boolean> {
  const job = await db.query<{
    callback_url: string | null;
    status: string;
    status_reason: string | null;
    credits_used: number;
    item_total: number;
    progress: Record<string, number> | null;
  }>(
    `SELECT j.callback_url, j.status, j.status_reason, j.credits_used, j.item_total,
            (SELECT jsonb_object_agg(s.status, s.n) FROM
              (SELECT status, count(*)::int AS n FROM ingest_job_item WHERE job_id = j.id GROUP BY status) s
            ) AS progress
     FROM ingest_job j WHERE j.id = $1`,
    [jobId],
  );
  const row = job.rows[0];
  const url = row?.callback_url ?? defaultUrl;
  if (!row || !url) {
    return false;
  }
  const payload = {
    event,
    jobId,
    status: row.status,
    statusReason: row.status_reason,
    creditsUsed: row.credits_used,
    itemTotal: row.item_total,
    progress: row.progress ?? {},
    occurredAt: new Date().toISOString(),
  };
  const result = await db.query(
    `INSERT INTO ingest_webhook_delivery (job_id, event, url, payload) VALUES ($1, $2, $3, $4)
     ON CONFLICT (job_id, event) DO NOTHING`,
    [jobId, event, url, JSON.stringify(payload)],
  );
  return (result.rowCount ?? 0) > 0;
}

/** Sender ventende webhooks, signeret med INGEST_WEBHOOK_SECRET. Eksponentiel backoff ved fejl. */
export async function deliverPendingWebhooks(
  db: Queryable,
  options: { secret: string; fetch?: FetchLike; nowSeconds?: () => number; limit?: number },
): Promise<{ delivered: number; failed: number }> {
  const fetchImpl = options.fetch ?? (globalThis.fetch as unknown as FetchLike);
  const pending = await db.query<{
    id: string;
    event: string;
    url: string;
    payload: unknown;
    attempts: number;
  }>(
    `SELECT id, event, url, payload, attempts FROM ingest_webhook_delivery
     WHERE delivered_at IS NULL AND attempts < $1 AND next_attempt_at <= now()
     ORDER BY next_attempt_at LIMIT $2`,
    [MAX_WEBHOOK_ATTEMPTS, options.limit ?? 20],
  );
  let delivered = 0;
  let failed = 0;
  for (const row of pending.rows) {
    const body = JSON.stringify(row.payload);
    const timestamp = String(options.nowSeconds?.() ?? Math.floor(Date.now() / 1000));
    let status: number | null = null;
    let errorText: string | null = null;
    try {
      const response = await fetchImpl(row.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-KC-Event": row.event,
          "X-KC-Delivery": row.id,
          [TIMESTAMP_HEADER]: timestamp,
          [SIGNATURE_HEADER]: signatureHeaderValue(options.secret, `${timestamp}.${body}`),
        },
        body,
      });
      status = response.status;
      if (!response.ok) {
        errorText = `HTTP ${response.status}`;
      }
    } catch (error) {
      errorText = error instanceof Error ? error.message : String(error);
    }
    if (errorText === null) {
      delivered += 1;
      await db.query(
        `UPDATE ingest_webhook_delivery SET delivered_at = now(), attempts = attempts + 1,
                last_status_code = $2, last_error = NULL WHERE id = $1`,
        [row.id, status],
      );
    } else {
      failed += 1;
      const backoffSeconds = Math.min(30 * 2 ** row.attempts, 3600);
      await db.query(
        `UPDATE ingest_webhook_delivery SET attempts = attempts + 1, last_status_code = $2, last_error = $3,
                next_attempt_at = now() + make_interval(secs => $4) WHERE id = $1`,
        [row.id, status, errorText.slice(0, 500), backoffSeconds],
      );
    }
  }
  return { delivered, failed };
}
