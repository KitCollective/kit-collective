import {
  type ConnectionSource,
  inTransaction,
  type Queryable,
  requireRow,
  type TransactionClient,
} from "./db.js";
import { parseFkaUrl } from "./fka-url.js";
import { retryFailedImages } from "./image-worker.js";
import { canonicalSeasonLabel } from "./kit-identity.js";
import { upsertSourceUrl } from "./registry.js";

export type JobScope =
  | { kind: "url"; url: string }
  | { kind: "urls"; urls: string[] }
  | { kind: "clubs"; orgIds: string[]; seasonFrom?: string; seasonTo?: string }
  | { kind: "season_range"; from: string; to: string; orgIds?: string[] };

export type JobMode = "fetch" | "reparse" | "revalidate";

export type CreateJobRequest = {
  scope: JobScope;
  mode: JobMode;
  dryRun?: boolean;
  /** Also fetch URLs that have already been fetched (mode fetch only). */
  refetch?: boolean;
  maxCredits?: number | null;
  callbackUrl?: string | null;
  requestedBy?: string | null;
  idempotencyKey?: string | null;
};

export type JobSummary = {
  id: string | null;
  dryRun: boolean;
  mode: JobMode;
  scope: JobScope;
  status: string;
  itemTotal: number;
  creditsEstimated: number;
  maxCredits: number | null;
  unknownUrls: string[];
};

export class JobRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "JobRequestError";
  }
}

/** Basic mode costs 1 credit per page at Firecrawl. */
export const CREDITS_PER_PAGE = 1;
export const MAX_URLS_PER_REQUEST = 5000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function seasonBounds(from?: string, to?: string): { from: string | null; to: string | null } {
  const f = from ? canonicalSeasonLabel(from) : undefined;
  const t = to ? canonicalSeasonLabel(to) : undefined;
  if (from && !f) {
    throw new JobRequestError(`Unknown season format: ${from}`, "invalid_season");
  }
  if (to && !t) {
    throw new JobRequestError(`Unknown season format: ${to}`, "invalid_season");
  }
  return { from: f ?? null, to: t ?? null };
}

/** Validates and normalizes a scope from the API. */
export function parseJobScope(input: unknown): JobScope {
  // SAFETY: typeof "object" is checked; each field is validated on its own below.
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const kind = raw.kind;
  const orgIds = Array.isArray(raw.orgIds)
    ? raw.orgIds.filter((id): id is string => typeof id === "string")
    : undefined;
  if (orgIds?.some((id) => !UUID.test(id))) {
    throw new JobRequestError("orgIds must be UUIDs", "invalid_scope");
  }
  switch (kind) {
    case "url":
      if (typeof raw.url !== "string") {
        throw new JobRequestError("scope.url is required", "invalid_scope");
      }
      return { kind, url: raw.url };
    case "urls": {
      const urls = Array.isArray(raw.urls)
        ? raw.urls.filter((u): u is string => typeof u === "string")
        : [];
      if (urls.length === 0 || urls.length > MAX_URLS_PER_REQUEST) {
        throw new JobRequestError(
          `scope.urls must have 1-${MAX_URLS_PER_REQUEST} URLs`,
          "invalid_scope",
        );
      }
      return { kind, urls };
    }
    case "clubs": {
      if (!orgIds || orgIds.length === 0) {
        throw new JobRequestError("scope.orgIds is required", "invalid_scope");
      }
      const bounds = seasonBounds(
        typeof raw.seasonFrom === "string" ? raw.seasonFrom : undefined,
        typeof raw.seasonTo === "string" ? raw.seasonTo : undefined,
      );
      return {
        kind,
        orgIds,
        ...(bounds.from ? { seasonFrom: bounds.from } : {}),
        ...(bounds.to ? { seasonTo: bounds.to } : {}),
      };
    }
    case "season_range": {
      if (typeof raw.from !== "string" || typeof raw.to !== "string") {
        throw new JobRequestError("scope.from and scope.to are required", "invalid_scope");
      }
      const bounds = seasonBounds(raw.from, raw.to);
      if (!bounds.from || !bounds.to) {
        throw new JobRequestError("scope.from and scope.to are required", "invalid_scope");
      }
      return {
        kind,
        from: bounds.from,
        to: bounds.to,
        ...(orgIds && orgIds.length > 0 ? { orgIds } : {}),
      };
    }
    default:
      throw new JobRequestError(
        "scope.kind must be url, urls, clubs or season_range",
        "invalid_scope",
      );
  }
}

/** Resolves a scope to source_url ids. Unknown single URLs are registered. */
async function resolveScopeUrlIds(
  db: Queryable,
  scope: JobScope,
): Promise<{ ids: string[]; unknownUrls: string[] }> {
  if (scope.kind === "url" || scope.kind === "urls") {
    const urls = scope.kind === "url" ? [scope.url] : scope.urls;
    const ids: string[] = [];
    const unknownUrls: string[] = [];
    for (const url of urls) {
      const facts = parseFkaUrl(url);
      if (!facts) {
        unknownUrls.push(url);
        continue;
      }
      ids.push(await upsertSourceUrl(db, facts));
    }
    return { ids: [...new Set(ids)], unknownUrls };
  }
  const orgIds = scope.orgIds ?? null;
  const from = scope.kind === "clubs" ? (scope.seasonFrom ?? null) : scope.from;
  const to = scope.kind === "clubs" ? (scope.seasonTo ?? null) : scope.to;
  const result = await db.query<{ id: string }>(
    `SELECT su.id
     FROM source_url su
     JOIN source_url_match m ON m.source_url_id = su.id
     JOIN organization_season os ON os.id = m.organization_season_id
     JOIN canonical_season cs ON cs.id = os.season_id
     WHERE su.item_kind IN ('kit', 'gk_kit') AND su.status <> 'ignored'
       AND m.match_status IN ('season_matched', 'kit_linked')
       AND ($1::uuid[] IS NULL OR m.organization_id = ANY($1::uuid[]))
       AND ($2::text IS NULL OR cs.starts_on >= (SELECT starts_on FROM canonical_season WHERE label = $2))
       AND ($3::text IS NULL OR cs.starts_on <= (SELECT starts_on FROM canonical_season WHERE label = $3))
     ORDER BY su.external_id::bigint`,
    [orgIds, from, to],
  );
  return { ids: result.rows.map((row) => row.id), unknownUrls: [] };
}

/** Creates a job (or, on dry_run, computes its size and cost). */
export async function createIngestJob(
  source: ConnectionSource,
  request: CreateJobRequest,
  /**
   * Runs in the job's transaction once the job and its pages are written, before it commits.
   * Admin checks its limits and writes its audit record here; throwing creates nothing.
   */
  alongside?: (tx: TransactionClient, created: JobSummary & { id: string }) => Promise<void>,
): Promise<JobSummary> {
  return inTransaction(source, (tx) => createIngestJobIn(tx, request, alongside)).catch(
    (error: unknown) => {
      if (error instanceof DryRunRollback) {
        return error.summary;
      }
      throw error;
    },
  );
}

/**
 * The job itself, written on a transaction the caller holds: Admin queues a reparse in the same
 * transaction as the mapping that caused it (ticket 40). A dry run throws `DryRunRollback`, which
 * the caller's transaction must roll back.
 */
export async function createIngestJobIn(
  tx: TransactionClient,
  request: CreateJobRequest,
  alongside?: (tx: TransactionClient, created: JobSummary & { id: string }) => Promise<void>,
): Promise<JobSummary> {
  if (request.maxCredits !== undefined && request.maxCredits !== null && request.maxCredits <= 0) {
    throw new JobRequestError("maxCredits must be positive", "invalid_max_credits");
  }
  const { ids, unknownUrls } = await resolveScopeUrlIds(tx, request.scope);
  let eligible: { id: string; raw_page_id: string | null }[];
  if (request.mode === "fetch") {
    const rows = await tx.query<{ id: string; raw_page_id: string | null }>(
      `SELECT su.id, NULL::uuid AS raw_page_id FROM source_url su
         WHERE su.id = ANY($1::uuid[])
           AND su.status <> 'ignored'
           AND ($2::boolean OR su.status <> 'fetched')`,
      [ids, request.refetch === true],
    );
    eligible = rows.rows;
  } else {
    const rows = await tx.query<{ id: string; raw_page_id: string | null }>(
      `SELECT su.id,
                (SELECT rp.id FROM raw_page rp WHERE rp.source_url_id = su.id AND rp.http_status = 200
                 ORDER BY rp.fetched_at DESC LIMIT 1) AS raw_page_id
         FROM source_url su WHERE su.id = ANY($1::uuid[])`,
      [ids],
    );
    eligible = rows.rows.filter((row) => row.raw_page_id !== null);
  }
  const creditsEstimated = request.mode === "fetch" ? eligible.length * CREDITS_PER_PAGE : 0;
  const summary: JobSummary = {
    id: null,
    dryRun: request.dryRun === true,
    mode: request.mode,
    scope: request.scope,
    status: request.dryRun ? "dry_run" : "queued",
    itemTotal: eligible.length,
    creditsEstimated,
    maxCredits: request.maxCredits ?? null,
    unknownUrls,
  };
  if (request.dryRun) {
    // A dry run must leave no trace — not even registered single URLs.
    throw new DryRunRollback(summary);
  }
  if (eligible.length === 0) {
    throw new JobRequestError("Scope resolved to no eligible URLs", "empty_scope");
  }
  const job = await tx.query<{ id: string }>(
    `INSERT INTO ingest_job (scope_kind, scope, mode, status, requested_by, idempotency_key, callback_url,
                               max_credits, credits_estimated, item_total)
       VALUES ($1,$2,$3,'queued',$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      request.scope.kind,
      JSON.stringify(request.scope),
      request.mode,
      request.requestedBy ?? null,
      request.idempotencyKey ?? null,
      request.callbackUrl ?? null,
      request.maxCredits ?? null,
      creditsEstimated,
      eligible.length,
    ],
  );
  const jobId = requireRow(job.rows, "ingest_job").id;
  await tx.query(
    `INSERT INTO ingest_job_item (job_id, source_url_id, status, raw_page_id)
       SELECT $1, e.id, $2::ingest_item_status, e.raw_page_id
       FROM unnest($3::uuid[], $4::uuid[]) AS e(id, raw_page_id)`,
    [
      jobId,
      request.mode === "fetch" ? "pending" : "fetched",
      eligible.map((row) => row.id),
      eligible.map((row) => row.raw_page_id),
    ],
  );
  const created = { ...summary, id: jobId };
  await alongside?.(tx, created);
  return created;
}

export class DryRunRollback extends Error {
  constructor(readonly summary: JobSummary) {
    super("dry run");
  }
}

export type JobControlAction = "pause" | "resume" | "cancel" | "retry";

/** Pause/resume/cancel/retry. Returns the job's new status, or null if the job does not exist. */
export async function controlIngestJob(
  source: ConnectionSource,
  jobId: string,
  action: JobControlAction,
  /**
   * Runs in the control's transaction with the status before and after, before it commits. Admin
   * writes its audit record here; throwing rolls the control back.
   */
  alongside?: (
    tx: TransactionClient,
    change: { before: string; after: string; requeued?: number },
  ) => Promise<void>,
): Promise<{ status: string; requeued?: number } | null> {
  return inTransaction(source, async (tx) => {
    const current = await tx.query<{ status: string; mode: string }>(
      "SELECT status, mode FROM ingest_job WHERE id = $1 FOR UPDATE",
      [jobId],
    );
    const job = current.rows[0];
    if (!job) {
      return null;
    }
    const done = async (result: { status: string; requeued?: number }) => {
      await alongside?.(tx, {
        before: job.status,
        after: result.status,
        requeued: result.requeued,
      });
      return result;
    };
    const terminal = ["completed", "failed", "cancelled"];
    if (action === "pause") {
      if (terminal.includes(job.status)) {
        throw new JobRequestError(`Job is ${job.status}`, "job_not_active");
      }
      // The worker checks the status before each batch, so a batch in flight is allowed to finish.
      await tx.query(
        `UPDATE ingest_job SET status = 'paused', paused_at = now(), status_reason = 'paused_by_admin',
                updated_at = now() WHERE id = $1`,
        [jobId],
      );
      return done({ status: "paused" });
    }
    if (action === "resume") {
      if (job.status !== "paused" && job.status !== "paused_blocked") {
        throw new JobRequestError(`Job is ${job.status}, not paused`, "job_not_paused");
      }
      await tx.query(
        `UPDATE ingest_job SET status = 'queued', paused_at = NULL, status_reason = NULL,
                blocked_count = 0, updated_at = now() WHERE id = $1`,
        [jobId],
      );
      return done({ status: "queued" });
    }
    if (action === "cancel") {
      if (terminal.includes(job.status)) {
        return done({ status: job.status });
      }
      await tx.query(
        `UPDATE ingest_job_item SET status = 'cancelled', updated_at = now()
         WHERE job_id = $1 AND status IN ('pending')`,
        [jobId],
      );
      await tx.query(
        `UPDATE ingest_job SET status = 'cancelled', finished_at = now(), status_reason = 'cancelled_by_admin',
                updated_at = now() WHERE id = $1`,
        [jobId],
      );
      return done({ status: "cancelled" });
    }
    // retry: failed and quarantined (and cancelled) items only. If the page already has raw content,
    // it is reparsed without a new fetch (no credits).
    const requeued = await tx.query(
      `UPDATE ingest_job_item SET
         status = CASE WHEN raw_page_id IS NOT NULL THEN 'fetched'::ingest_item_status
                       ELSE 'pending'::ingest_item_status END,
         last_error_code = NULL, next_attempt_at = NULL, locked_by = NULL, locked_at = NULL,
         updated_at = now()
       WHERE job_id = $1 AND status IN ('failed', 'quarantined', 'cancelled')`,
      [jobId],
    );
    await tx.query(
      `UPDATE ingest_job SET status = 'queued', finished_at = NULL, status_reason = 'retry',
              blocked_count = 0, updated_at = now() WHERE id = $1`,
      [jobId],
    );
    // Images that could not be fetched get new attempts.
    await retryFailedImages(tx, jobId);
    return done({ status: "queued", requeued: requeued.rowCount ?? 0 });
  });
}

export type JobView = {
  id: string;
  scopeKind: string;
  scope: unknown;
  mode: string;
  status: string;
  statusReason: string | null;
  itemTotal: number;
  creditsEstimated: number;
  creditsUsed: number;
  maxCredits: number | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  progress: Record<string, number>;
};

type JobRow = {
  id: string;
  scope_kind: string;
  scope: unknown;
  mode: string;
  status: string;
  status_reason: string | null;
  item_total: number;
  credits_estimated: number;
  credits_used: number;
  max_credits: number | null;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
  progress: Record<string, number> | null;
};

function toJobView(row: JobRow): JobView {
  return {
    id: row.id,
    scopeKind: row.scope_kind,
    scope: row.scope,
    mode: row.mode,
    status: row.status,
    statusReason: row.status_reason,
    itemTotal: row.item_total,
    creditsEstimated: row.credits_estimated,
    creditsUsed: row.credits_used,
    maxCredits: row.max_credits,
    createdAt: row.created_at.toISOString(),
    startedAt: row.started_at?.toISOString() ?? null,
    finishedAt: row.finished_at?.toISOString() ?? null,
    progress: row.progress ?? {},
  };
}

const JOB_SELECT = `
  SELECT j.id, j.scope_kind, j.scope, j.mode, j.status, j.status_reason, j.item_total, j.credits_estimated,
         j.credits_used, j.max_credits, j.created_at, j.started_at, j.finished_at,
         (SELECT jsonb_object_agg(s.status, s.n) FROM
            (SELECT status, count(*)::int AS n FROM ingest_job_item WHERE job_id = j.id GROUP BY status) s
         ) AS progress
  FROM ingest_job j`;

export async function getIngestJob(db: Queryable, jobId: string): Promise<JobView | null> {
  const result = await db.query<JobRow>(`${JOB_SELECT} WHERE j.id = $1`, [jobId]);
  return result.rows[0] ? toJobView(result.rows[0]) : null;
}

export async function listIngestJobs(
  db: Queryable,
  filter: { status?: string; limit?: number },
): Promise<JobView[]> {
  const result = await db.query<JobRow>(
    `${JOB_SELECT} WHERE ($1::text IS NULL OR j.status::text = $1) ORDER BY j.created_at DESC LIMIT $2`,
    [filter.status ?? null, Math.min(Math.max(filter.limit ?? 50, 1), 200)],
  );
  return result.rows.map(toJobView);
}

const ADMIN_JOB_SELECT = `${JOB_SELECT.replace(
  "j.finished_at,",
  "j.finished_at, j.requested_by, ru.email AS requested_by_email,",
)}
  LEFT JOIN "user" ru ON ru.id::text = j.requested_by`;

type AdminJobRow = JobRow & { requested_by: string | null; requested_by_email: string | null };

const toAdminJobView = (row: AdminJobRow) => ({
  ...toJobView(row),
  requestedBy: row.requested_by,
  requestedByEmail: row.requested_by_email,
});

/** One job for Staff in Admin, with who asked for it. */
export async function getIngestJobForAdmin(
  db: Queryable,
  jobId: string,
): Promise<(JobView & { requestedBy: string | null; requestedByEmail: string | null }) | null> {
  const result = await db.query<AdminJobRow>(`${ADMIN_JOB_SELECT} WHERE j.id = $1`, [jobId]);
  return result.rows[0] ? toAdminJobView(result.rows[0]) : null;
}

/** One page of a job's items for Staff in Admin, with the total. */
export async function listIngestJobItemsPage(
  db: Queryable,
  jobId: string,
  filter: { status?: string; limit: number; offset: number },
): Promise<{
  rows: Array<{
    id: string;
    status: string;
    url: string;
    externalId: string | null;
    attempts: number;
    creditsUsed: number;
    lastErrorCode: string | null;
    updatedAt: string;
  }>;
  total: number;
}> {
  const status = filter.status ?? null;
  const [page, counted] = await Promise.all([
    db.query<{
      id: string;
      status: string;
      url: string;
      external_id: string | null;
      attempts: number;
      credits_used: number;
      last_error_code: string | null;
      updated_at: Date;
    }>(
      `SELECT i.id, i.status, su.url, su.external_id, i.attempts, i.credits_used, i.last_error_code,
              i.updated_at
       FROM ingest_job_item i
       JOIN source_url su ON su.id = i.source_url_id
       WHERE i.job_id = $1 AND ($2::text IS NULL OR i.status::text = $2)
       ORDER BY i.updated_at DESC, i.id LIMIT $3 OFFSET $4`,
      [jobId, status, filter.limit, filter.offset],
    ),
    db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM ingest_job_item i
       WHERE i.job_id = $1 AND ($2::text IS NULL OR i.status::text = $2)`,
      [jobId, status],
    ),
  ]);
  return {
    total: counted.rows[0]?.total ?? 0,
    rows: page.rows.map((row) => ({
      id: row.id,
      status: row.status,
      url: row.url,
      externalId: row.external_id,
      attempts: row.attempts,
      creditsUsed: row.credits_used,
      lastErrorCode: row.last_error_code,
      updatedAt: row.updated_at.toISOString(),
    })),
  };
}

/**
 * One page of jobs for Staff in Admin, with who asked for each and the total. The signed API's
 * `listIngestJobs` keeps its own shape.
 */
export async function listIngestJobsPage(
  db: Queryable,
  filter: { status?: string; limit: number; offset: number },
): Promise<{
  rows: Array<JobView & { requestedBy: string | null; requestedByEmail: string | null }>;
  total: number;
  /** Every job, whatever the status filter. */
  totalAll: number;
  /** Jobs per status, most first (ticket 47). */
  statuses: { value: string; count: number }[];
}> {
  const status = filter.status ?? null;
  const [page, grouped] = await Promise.all([
    db.query<AdminJobRow>(
      `${ADMIN_JOB_SELECT}
       WHERE ($1::text IS NULL OR j.status::text = $1)
       ORDER BY j.created_at DESC, j.id DESC LIMIT $2 OFFSET $3`,
      [status, filter.limit, filter.offset],
    ),
    db.query<{ value: string; count: number }>(
      "SELECT status::text AS value, count(*)::int AS count FROM ingest_job GROUP BY 1",
    ),
  ]);
  const statuses = grouped.rows.sort(
    (left, right) => right.count - left.count || left.value.localeCompare(right.value),
  );
  const totalAll = statuses.reduce((sum, row) => sum + row.count, 0);
  return {
    rows: page.rows.map(toAdminJobView),
    total: status ? (statuses.find((row) => row.value === status)?.count ?? 0) : totalAll,
    totalAll,
    statuses,
  };
}

export async function listIngestJobItems(
  db: Queryable,
  jobId: string,
  filter: { status?: string; limit?: number; offset?: number },
): Promise<Record<string, unknown>[]> {
  const result = await db.query(
    `SELECT i.id, i.status, i.attempts, i.credits_used AS "creditsUsed", i.last_error_code AS "lastErrorCode",
            i.raw_page_id AS "rawPageId", i.updated_at AS "updatedAt",
            su.id AS "sourceUrlId", su.url, su.external_id AS "externalId",
            m.organization_id AS "organizationId", m.kit_id AS "kitId"
     FROM ingest_job_item i
     JOIN source_url su ON su.id = i.source_url_id
     LEFT JOIN source_url_match m ON m.source_url_id = su.id
     WHERE i.job_id = $1 AND ($2::text IS NULL OR i.status::text = $2)
     ORDER BY su.external_id::bigint LIMIT $3 OFFSET $4`,
    [
      jobId,
      filter.status ?? null,
      Math.min(Math.max(filter.limit ?? 100, 1), 1000),
      Math.max(filter.offset ?? 0, 0),
    ],
  );
  return result.rows;
}
