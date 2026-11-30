import { type ConnectionSource, inTransaction, type Queryable } from "./db.js";
import {
  FirecrawlApiError,
  type FirecrawlBatchResult,
  type FirecrawlDocument,
  normalizeFirecrawlUrl,
} from "./firecrawl-client.js";
import { sha256Hex } from "./hmac.js";
import { type IssueCode, recordIssue } from "./issues.js";
import { claimFetchBatch, FETCH_BATCH_SIZE } from "./queue.js";
import { type RawStore, rawObjectKeys } from "./raw-store.js";
import { enqueueWebhook } from "./webhooks.js";

/** Pauses the job if a batch yields more than this many 403 responses. */
export const BLOCKED_PER_BATCH_THRESHOLD = 3;
export const MAX_FETCH_ATTEMPTS = 3;

export interface BatchScraper {
  batchScrape(urls: string[]): Promise<FirecrawlBatchResult>;
}

export type FetchWorkerDeps = {
  db: ConnectionSource;
  scraper: BatchScraper;
  rawStore: RawStore;
  workerId: string;
  webhookUrl?: string | null;
  batchSize?: number;
  log?: (event: string, data: Record<string, unknown>) => void;
};

export type FetchBatchOutcome = {
  jobId: string | null;
  claimed: number;
  fetched: number;
  failed: number;
  retried: number;
  blocked403: number;
  rateLimited: number;
  creditsUsed: number;
  jobPausedReason: string | null;
  /** How long the worker should wait before the next batch (429/backoff). */
  backoffMs: number;
};

function emptyOutcome(jobId: string | null = null): FetchBatchOutcome {
  return {
    jobId,
    claimed: 0,
    fetched: 0,
    failed: 0,
    retried: 0,
    blocked403: 0,
    rateLimited: 0,
    creditsUsed: 0,
    jobPausedReason: null,
    backoffMs: 0,
  };
}

/** Splits the batch's credits across the documents. Firecrawl usually reports only the sum per batch. */
export function attributeCredits(result: FirecrawlBatchResult): Map<string, number> {
  const out = new Map<string, number>();
  const docs = result.documents;
  if (docs.length === 0) {
    return out;
  }
  if (docs.every((doc) => doc.creditsUsed !== null)) {
    for (const doc of docs) {
      out.set(doc.sourceUrl, doc.creditsUsed ?? 0);
    }
    return out;
  }
  const total = result.creditsUsed ?? docs.length;
  const base = Math.floor(total / docs.length);
  let remainder = total - base * docs.length;
  for (const doc of docs) {
    out.set(doc.sourceUrl, base + (remainder > 0 ? 1 : 0));
    remainder -= 1;
  }
  return out;
}

function isChallenge(doc: FirecrawlDocument): boolean {
  return (
    /just a moment/i.test(doc.title ?? "") ||
    /challenge-platform|cf-mitigated|cf_chl_opt/i.test((doc.rawHtml ?? "").slice(0, 20000))
  );
}

async function pauseJob(
  db: Queryable,
  jobId: string,
  status: "paused" | "paused_blocked",
  reason: string,
) {
  await db.query(
    `UPDATE ingest_job SET status = $2, status_reason = $3, paused_at = now(), updated_at = now()
     WHERE id = $1 AND status IN ('queued', 'running')`,
    [jobId, status, reason],
  );
}

async function releaseItems(
  db: Queryable,
  itemIds: string[],
  delaySeconds: number,
  undoAttempt: boolean,
): Promise<void> {
  if (itemIds.length === 0) {
    return;
  }
  await db.query(
    `UPDATE ingest_job_item SET status = 'pending', locked_by = NULL, locked_at = NULL,
            attempts = CASE WHEN $3::boolean THEN GREATEST(attempts - 1, 0) ELSE attempts END,
            next_attempt_at = now() + make_interval(secs => $2), updated_at = now()
     WHERE id = ANY($1::uuid[])`,
    [itemIds, delaySeconds, undoAttempt],
  );
}

/**
 * FetchWorker — one batch: lock up to 25 URLs from one job, call Firecrawl (basic only), store raw
 * HTML and markdown in R2 and raw_page, log every attempt in source_url_fetch, update credits per URL
 * and per job, and hand the pages on to the parse queue (status 'fetched').
 */
export async function processFetchBatch(deps: FetchWorkerDeps): Promise<FetchBatchOutcome> {
  const log = deps.log ?? (() => undefined);
  const claim = await claimFetchBatch(deps.db, deps.workerId, deps.batchSize ?? FETCH_BATCH_SIZE);
  if (!claim) {
    return emptyOutcome();
  }
  if ("capReached" in claim) {
    await pauseJob(deps.db, claim.jobId, "paused", "credit_cap_reached");
    log("job.paused", { jobId: claim.jobId, reason: "credit_cap_reached" });
    return { ...emptyOutcome(claim.jobId), jobPausedReason: "credit_cap_reached" };
  }
  const outcome = emptyOutcome(claim.jobId);
  outcome.claimed = claim.items.length;
  const byUrl = new Map(claim.items.map((item) => [normalizeFirecrawlUrl(item.url), item]));

  let result: FirecrawlBatchResult;
  try {
    result = await deps.scraper.batchScrape(claim.items.map((item) => item.url));
  } catch (error) {
    const ids = claim.items.map((item) => item.id);
    if (error instanceof FirecrawlApiError) {
      if (error.httpStatus === 429) {
        await releaseItems(deps.db, ids, error.retryAfterSeconds ?? 60, true);
        outcome.rateLimited = ids.length;
        outcome.retried = ids.length;
        outcome.backoffMs = (error.retryAfterSeconds ?? 60) * 1000;
        log("firecrawl.rate_limited", { jobId: claim.jobId });
        return outcome;
      }
      if (error.httpStatus === 401 || error.httpStatus === 402 || error.httpStatus === 403) {
        const reason =
          error.httpStatus === 402 ? "firecrawl_payment_required" : "firecrawl_auth_failed";
        await releaseItems(deps.db, ids, 0, true);
        await pauseJob(deps.db, claim.jobId, "paused", reason);
        outcome.jobPausedReason = reason;
        outcome.retried = ids.length;
        log("job.paused", { jobId: claim.jobId, reason });
        return outcome;
      }
    }
    // Temporary error (5xx, timeout): retry later, up to MAX_FETCH_ATTEMPTS.
    const message = error instanceof Error ? error.message : String(error);
    const retry = claim.items.filter((item) => item.attempts < MAX_FETCH_ATTEMPTS).map((i) => i.id);
    const giveUp = claim.items.filter((item) => item.attempts >= MAX_FETCH_ATTEMPTS);
    await releaseItems(deps.db, retry, 30 * 2 ** Math.min(claim.items[0]?.attempts ?? 1, 5), false);
    for (const item of giveUp) {
      await inTransaction(deps.db, async (tx) => {
        await tx.query(
          `UPDATE ingest_job_item SET status = 'failed', last_error_code = 'firecrawl_error',
                  locked_by = NULL, locked_at = NULL, updated_at = now() WHERE id = $1`,
          [item.id],
        );
        await recordIssue(tx, {
          code: "firecrawl_error",
          severity: "error",
          stage: "fetch",
          sourceUrlId: item.sourceUrlId,
          jobItemId: item.id,
          message,
        });
      });
    }
    outcome.retried = retry.length;
    outcome.failed = giveUp.length;
    outcome.backoffMs = 30_000;
    log("firecrawl.error", { jobId: claim.jobId, message });
    return outcome;
  }

  const credits = attributeCredits(result);
  const seen = new Set<string>();
  for (const doc of result.documents) {
    const item = byUrl.get(doc.sourceUrl);
    if (!item || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    const creditsUsed = credits.get(doc.sourceUrl) ?? 0;
    outcome.creditsUsed += creditsUsed;
    const status = doc.statusCode ?? (doc.error ? 0 : 200);
    const challenge = isChallenge(doc);

    const html = doc.rawHtml?.trim() ? doc.rawHtml : null;
    const content = html ?? (doc.markdown?.trim() ? doc.markdown : null);
    if (status === 200 && content && !challenge) {
      // Hash of the HTML (or of the markdown if that is all Firecrawl returned).
      const sha = sha256Hex(content);
      const keys = rawObjectKeys("fka", sha);
      // R2 first: content-addressed and immutable, so a rerun never overwrites anything.
      if (html) {
        await deps.rawStore.put(keys.html, html, "text/html; charset=utf-8");
      }
      if (doc.markdown) {
        await deps.rawStore.put(keys.markdown, doc.markdown, "text/markdown; charset=utf-8");
      }
      await inTransaction(deps.db, async (tx) => {
        const inserted = await tx.query<{ id: string }>(
          `INSERT INTO raw_page (source_url_id, url, http_status, sha256, html_object_key, markdown_object_key,
                                 byte_size, fetch_method, provider_ref)
           VALUES ($1,$2,200,$3,$4,$5,$6,'firecrawl_batch',$7)
           ON CONFLICT (source_url_id, sha256) DO UPDATE SET provider_ref = raw_page.provider_ref
           RETURNING id`,
          [
            item.sourceUrlId,
            item.url,
            sha,
            html ? keys.html : null,
            doc.markdown ? keys.markdown : null,
            Buffer.byteLength(content, "utf8"),
            doc.scrapeId ?? result.batchId,
          ],
        );
        const rawPageId = inserted.rows[0]?.id ?? null;
        await tx.query(
          `INSERT INTO source_url_fetch (source_url_id, job_item_id, method, http_status, credits_used,
                                         provider_ref, raw_page_id)
           VALUES ($1,$2,'firecrawl_batch',200,$3,$4,$5)`,
          [item.sourceUrlId, item.id, creditsUsed, doc.scrapeId ?? result.batchId, rawPageId],
        );
        await tx.query(
          `UPDATE ingest_job_item SET status = 'fetched', raw_page_id = $2, credits_used = credits_used + $3,
                  last_error_code = NULL, locked_by = NULL, locked_at = NULL, updated_at = now()
           WHERE id = $1`,
          [item.id, rawPageId, creditsUsed],
        );
        await tx.query(
          `UPDATE source_url SET status = 'fetched', last_checked_at = now(), last_fetched_ok_at = now(),
                  last_http_status = 200, last_fetch_method = 'firecrawl_batch',
                  fetch_attempts = fetch_attempts + 1, credits_used_total = credits_used_total + $2,
                  updated_at = now()
           WHERE id = $1`,
          [item.sourceUrlId, creditsUsed],
        );
      });
      outcome.fetched += 1;
      continue;
    }

    // Non-200 (or a challenge page disguised as 200).
    let code: IssueCode;
    let itemStatus: "failed" | "pending";
    let urlStatus: "failed" | "blocked" | null;
    let retryDelay = 0;
    if (status === 403 || challenge) {
      code = "http_403";
      itemStatus = "failed";
      urlStatus = "blocked";
      outcome.blocked403 += 1;
    } else if (status === 429) {
      code = "http_429";
      outcome.rateLimited += 1;
      itemStatus = item.attempts < MAX_FETCH_ATTEMPTS ? "pending" : "failed";
      urlStatus = itemStatus === "failed" ? "failed" : null;
      retryDelay = 60 * 2 ** item.attempts;
    } else if (status === 404 || status === 410) {
      code = "http_404";
      itemStatus = "failed";
      urlStatus = "failed";
    } else if (status >= 500 || status === 0) {
      code = doc.error ? "firecrawl_error" : "http_error";
      itemStatus = item.attempts < MAX_FETCH_ATTEMPTS ? "pending" : "failed";
      urlStatus = itemStatus === "failed" ? "failed" : null;
      retryDelay = 30 * 2 ** item.attempts;
    } else {
      code = "http_error";
      itemStatus = "failed";
      urlStatus = "failed";
    }
    await inTransaction(deps.db, async (tx) => {
      await tx.query(
        `INSERT INTO source_url_fetch (source_url_id, job_item_id, method, http_status, credits_used,
                                       error_code, error_message, provider_ref)
         VALUES ($1,$2,'firecrawl_batch',$3,$4,$5,$6,$7)`,
        [
          item.sourceUrlId,
          item.id,
          status || null,
          creditsUsed,
          code,
          (doc.error ?? (challenge ? "challenge page" : null))?.slice(0, 500) ?? null,
          doc.scrapeId ?? result.batchId,
        ],
      );
      await tx.query(
        `UPDATE ingest_job_item SET status = $2::ingest_item_status, last_error_code = $3, credits_used = credits_used + $4,
                next_attempt_at = CASE WHEN $2::ingest_item_status = 'pending' THEN now() + make_interval(secs => $5::int) ELSE NULL END,
                locked_by = NULL, locked_at = NULL, updated_at = now()
         WHERE id = $1`,
        [item.id, itemStatus, code, creditsUsed, retryDelay],
      );
      await tx.query(
        `UPDATE source_url SET status = COALESCE($2::source_url_status, status), last_checked_at = now(),
                last_http_status = $3, last_fetch_method = 'firecrawl_batch',
                fetch_attempts = fetch_attempts + 1, credits_used_total = credits_used_total + $4,
                updated_at = now()
         WHERE id = $1`,
        [item.sourceUrlId, urlStatus, status || null, creditsUsed],
      );
      if (itemStatus === "failed") {
        await recordIssue(tx, {
          code,
          severity: "error",
          stage: "fetch",
          sourceUrlId: item.sourceUrlId,
          jobItemId: item.id,
          message: `Fetch failed with ${status || "no status"}${challenge ? " (challenge page)" : ""}`,
          details: { httpStatus: status, error: doc.error, batchId: result.batchId },
        });
      }
    });
    if (itemStatus === "failed") {
      outcome.failed += 1;
    } else {
      outcome.retried += 1;
    }
  }

  // URLs Firecrawl did not return (or rejected as invalid).
  const missing = claim.items.filter((item) => !seen.has(item.id));
  for (const item of missing) {
    const giveUp = item.attempts >= MAX_FETCH_ATTEMPTS;
    await inTransaction(deps.db, async (tx) => {
      await tx.query(
        `UPDATE ingest_job_item SET status = $2, last_error_code = 'missing_in_batch',
                next_attempt_at = CASE WHEN $2::ingest_item_status = 'pending' THEN now() + interval '60 seconds' ELSE NULL END,
                locked_by = NULL, locked_at = NULL, updated_at = now()
         WHERE id = $1`,
        [item.id, giveUp ? "failed" : "pending"],
      );
      if (giveUp) {
        await recordIssue(tx, {
          code: "missing_in_batch",
          severity: "error",
          stage: "fetch",
          sourceUrlId: item.sourceUrlId,
          jobItemId: item.id,
          message: "URL was not returned by Firecrawl after several attempts",
          details: { invalid: result.invalidUrls.includes(item.url), batchId: result.batchId },
        });
      }
    });
    if (giveUp) {
      outcome.failed += 1;
    } else {
      outcome.retried += 1;
    }
  }

  await deps.db.query(
    `UPDATE ingest_job SET credits_used = credits_used + $2, blocked_count = blocked_count + $3,
            updated_at = now() WHERE id = $1`,
    [claim.jobId, outcome.creditsUsed, outcome.blocked403],
  );

  if (outcome.blocked403 > BLOCKED_PER_BATCH_THRESHOLD) {
    await pauseJob(
      deps.db,
      claim.jobId,
      "paused_blocked",
      `${outcome.blocked403} of ${claim.items.length} pages returned 403 in one batch`,
    );
    await enqueueWebhook(deps.db, claim.jobId, "job.blocked", deps.webhookUrl ?? null);
    outcome.jobPausedReason = "blocked";
    log("job.blocked", { jobId: claim.jobId, blocked: outcome.blocked403 });
  }
  if (outcome.rateLimited > 0) {
    outcome.backoffMs = Math.max(outcome.backoffMs, 60_000);
  }
  log("fetch.batch", { ...outcome });
  return outcome;
}
