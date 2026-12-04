import {
  type AdminIngestBudget,
  type AdminIngestJobItemList,
  type AdminIngestJobItemQuery,
  type AdminIngestJobList,
  type AdminIngestJobQuery,
  type AdminIngestJobRow,
  type AdminIngestOrganizationList,
  type AdminIngestStartPreview,
  type AdminIngestStartRequest,
  adminIngestBudgetSchema,
  adminIngestJobItemListSchema,
  adminIngestJobListSchema,
  adminIngestJobRowSchema,
  adminIngestOrganizationListSchema,
  adminIngestStartPreviewSchema,
  type IngestJobControl,
} from "@kit/api-contract";
import {
  type ClubOverviewFilter,
  type ConnectionSource,
  clubDetail,
  clubsOverview,
  controlIngestJob,
  createIngestJob,
  creditBudget,
  getIngestJob,
  getIngestJobForAdmin,
  issueSummary,
  type JobControlAction,
  type JobMode,
  JobRequestError,
  type JobScope,
  listIngestJobItems,
  listIngestJobItemsPage,
  listIngestJobs,
  listIngestJobsPage,
  listIssues,
  parseJobScope,
  resolveIssue,
  searchOrganizations,
  sha256Hex,
} from "@kit/ingest";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { recordStaffActionOnConnection } from "../audit/staff-audit.js";
import { INGEST_POOL } from "./ingest-pool.js";

const JOB_MODES: readonly JobMode[] = ["fetch", "reparse", "revalidate"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IdempotentResult = { statusCode: number; body: unknown; replayed: boolean };

function asRecord(value: unknown): Record<string, unknown> {
  // SAFETY: typeof "object", non-null and non-array are checked; the fields are validated one by one.
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

const COVERAGE_STATUSES = ["missing", "failed", "complete"] as const;
const ORGANIZATION_KINDS = ["club", "national_team"] as const;

function oneOf<T extends string>(values: readonly T[], value: unknown): T | undefined {
  return values.find((candidate) => candidate === value);
}

function optionalNumber(value: unknown, field: string): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new BadRequestException(`${field} must be a positive integer`);
  }
  return value;
}

function assertUuid(value: string, what: string): void {
  if (!UUID.test(value)) {
    throw new NotFoundException(`${what} not found`);
  }
}

function rethrow(error: unknown): never {
  if (error instanceof JobRequestError) {
    if (error.code === "job_not_active" || error.code === "job_not_paused") {
      throw new ConflictException({ message: error.message, code: error.code });
    }
    throw new BadRequestException({ message: error.message, code: error.code });
  }
  throw error;
}

@Injectable()
export class IngestService {
  constructor(@Inject(INGEST_POOL) private readonly pool: ConnectionSource) {}

  /**
   * Idempotency-Key: the same key + route + body returns the stored response again; the same key with
   * another body is rejected (422). The first response is stored after the action has succeeded.
   */
  async idempotent(
    key: string | undefined,
    route: string,
    body: string,
    statusCode: number,
    run: () => Promise<unknown>,
  ): Promise<IdempotentResult> {
    const trimmed = key?.trim();
    if (!trimmed || trimmed.length > 200) {
      throw new BadRequestException("Idempotency-Key header is required (max 200 characters)");
    }
    const requestSha = sha256Hex(body);
    const existing = await this.pool.query<{
      request_sha256: string;
      status_code: number;
      response: unknown;
    }>(
      "SELECT request_sha256, status_code, response FROM ingest_idempotency_key WHERE key = $1 AND route = $2",
      [trimmed, route],
    );
    const previous = existing.rows[0];
    if (previous) {
      if (previous.request_sha256 !== requestSha) {
        throw new UnprocessableEntityException(
          "Idempotency-Key was already used with another body",
        );
      }
      return { statusCode: previous.status_code, body: previous.response, replayed: true };
    }
    const response = await run();
    await this.pool.query(
      `INSERT INTO ingest_idempotency_key (key, route, request_sha256, status_code, response)
       VALUES ($1, $2, $3, $4, $5::jsonb) ON CONFLICT DO NOTHING`,
      [trimmed, route, requestSha, statusCode, JSON.stringify(response ?? null)],
    );
    return { statusCode, body: response, replayed: false };
  }

  clubs(query: Record<string, string | undefined>) {
    const status = oneOf(COVERAGE_STATUSES, query.status);
    const kind = oneOf(ORGANIZATION_KINDS, query.kind);
    if (query.status && !status) {
      throw new BadRequestException("status must be missing, failed or complete");
    }
    if (query.kind && !kind) {
      throw new BadRequestException("kind must be club or national_team");
    }
    if (query.competition) {
      assertUuid(query.competition, "Competition");
    }
    const filter: ClubOverviewFilter = {
      countryIso: query.country,
      competitionId: query.competition,
      seasonFrom: query.seasonFrom,
      seasonTo: query.seasonTo,
      status,
      kind,
      limit: query.limit ? Math.min(Number(query.limit) || 100, 500) : 100,
      offset: query.offset ? Math.max(Number(query.offset) || 0, 0) : 0,
    };
    return clubsOverview(this.pool, filter);
  }

  async club(orgId: string) {
    assertUuid(orgId, "Organization");
    const detail = await clubDetail(this.pool, orgId);
    if (!detail) {
      throw new NotFoundException("Organization not found");
    }
    return detail;
  }

  async createJob(input: unknown, requestedBy: string, idempotencyKey: string) {
    const body = asRecord(input);
    const mode = oneOf(JOB_MODES, body.mode ?? "fetch");
    if (!mode) {
      throw new BadRequestException("mode must be fetch, reparse or revalidate");
    }
    try {
      return await createIngestJob(this.pool, {
        scope: parseJobScope(body.scope),
        mode,
        dryRun: body.dryRun === true,
        refetch: body.refetch === true,
        maxCredits: optionalNumber(body.maxCredits, "maxCredits"),
        callbackUrl: typeof body.callbackUrl === "string" ? body.callbackUrl : null,
        requestedBy,
        idempotencyKey,
      });
    } catch (error) {
      rethrow(error);
    }
  }

  jobs(query: Record<string, string | undefined>) {
    return listIngestJobs(this.pool, {
      status: query.status,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  async job(jobId: string) {
    assertUuid(jobId, "Job");
    const job = await getIngestJob(this.pool, jobId);
    if (!job) {
      throw new NotFoundException("Job not found");
    }
    return job;
  }

  async jobItems(jobId: string, query: Record<string, string | undefined>) {
    await this.job(jobId);
    return listIngestJobItems(this.pool, jobId, {
      status: query.status,
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
    });
  }

  async control(jobId: string, action: JobControlAction) {
    assertUuid(jobId, "Job");
    try {
      const result = await controlIngestJob(this.pool, jobId, action);
      if (!result) {
        throw new NotFoundException("Job not found");
      }
      return { jobId, ...result };
    } catch (error) {
      rethrow(error);
    }
  }

  async issues(query: Record<string, string | undefined>) {
    const items = await listIssues(this.pool, {
      code: query.code,
      severity: query.severity,
      stage: query.stage,
      open: query.open === undefined ? true : query.open !== "false",
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
    });
    return { summary: await issueSummary(this.pool), items };
  }

  async resolve(issueId: string, input: unknown, resolvedBy: string) {
    assertUuid(issueId, "Issue");
    const body = asRecord(input);
    const resolution = typeof body.resolution === "string" ? body.resolution.trim() : "";
    if (!resolution) {
      throw new BadRequestException("resolution is required");
    }
    const mappingRaw = body.mapping === undefined ? undefined : asRecord(body.mapping);
    let mapping:
      | { source: string; entityKind: string; externalId: string; internalId: string }
      | undefined;
    if (mappingRaw) {
      const { source, entityKind, externalId, internalId } = mappingRaw;
      if (
        typeof source !== "string" ||
        typeof entityKind !== "string" ||
        typeof externalId !== "string" ||
        typeof internalId !== "string" ||
        !UUID.test(internalId)
      ) {
        throw new BadRequestException(
          "mapping needs source, entityKind, externalId and a uuid internalId",
        );
      }
      mapping = { source, entityKind, externalId, internalId };
    }
    const done = await resolveIssue(this.pool, issueId, { resolvedBy, resolution, mapping });
    if (!done) {
      throw new NotFoundException("Open issue not found");
    }
    return { issueId, resolved: true };
  }

  budget() {
    return creditBudget(this.pool, monthlyCreditBudget());
  }

  /** The jobs for Staff in Admin: one page, newest first, with who asked (ticket 34). */
  async adminJobs(query: AdminIngestJobQuery): Promise<AdminIngestJobList> {
    const page = await listIngestJobsPage(this.pool, {
      status: query.status,
      limit: query.limit,
      offset: query.offset,
    });
    return adminIngestJobListSchema.parse({ total: page.total, rows: page.rows.map(adminJobRow) });
  }

  /** One job for Staff in Admin (ticket 35). */
  async adminJob(jobId: string): Promise<AdminIngestJobRow> {
    const job = await getIngestJobForAdmin(this.pool, jobId);
    if (!job) {
      throw new NotFoundException("Job not found");
    }
    return adminIngestJobRowSchema.parse(adminJobRow(job));
  }

  /** One page of a job's pages for Staff in Admin (ticket 35). */
  async adminJobItems(
    jobId: string,
    query: AdminIngestJobItemQuery,
  ): Promise<AdminIngestJobItemList> {
    await this.adminJob(jobId);
    return adminIngestJobItemListSchema.parse(
      await listIngestJobItemsPage(this.pool, jobId, {
        status: query.status,
        limit: query.limit,
        offset: query.offset,
      }),
    );
  }

  /** Clubs and national teams by name, to pick a job's scope (ticket 36). */
  async adminOrganizations(q: string): Promise<AdminIngestOrganizationList> {
    return adminIngestOrganizationListSchema.parse({
      rows: await searchOrganizations(this.pool, { q, limit: 20 }),
    });
  }

  /** What a start would take, without starting it (ticket 36). */
  async adminPreviewStart(request: AdminIngestStartRequest): Promise<AdminIngestStartPreview> {
    try {
      const summary = await createIngestJob(this.pool, {
        scope: parseJobScope(request.scope),
        mode: request.mode,
        dryRun: true,
        maxCredits: request.maxCredits ?? null,
      });
      const budget = await creditBudget(this.pool, monthlyCreditBudget());
      const remaining = remainingOf(budget);
      return adminIngestStartPreviewSchema.parse({
        pages: summary.itemTotal,
        creditsEstimated: summary.creditsEstimated,
        maxCredits: request.maxCredits ?? null,
        creditsRemainingThisMonth: remaining,
        refusal:
          summary.itemTotal === 0
            ? "No page in this scope is waiting to be fetched."
            : limitRefusal(summary.creditsEstimated, request.maxCredits, remaining),
      });
    } catch (error) {
      rethrow(error);
    }
  }

  /**
   * Starts a job for Staff: the same job the signed API creates, with the Staff account as who
   * asked. Refused when it would pass its cap or the month's remaining budget; the check and the
   * audit record run in the job's own transaction, so a refused start writes nothing.
   */
  async adminStart(actorId: string, request: AdminIngestStartRequest): Promise<AdminIngestJobRow> {
    let jobId: string | null = null;
    try {
      const created = await createIngestJob(
        this.pool,
        {
          scope: parseJobScope(request.scope),
          mode: request.mode,
          maxCredits: request.maxCredits ?? null,
          requestedBy: actorId,
        },
        async (tx, job) => {
          const refusal = limitRefusal(
            job.creditsEstimated,
            request.maxCredits,
            remainingOf(await creditBudget(tx, monthlyCreditBudget())),
          );
          if (refusal) {
            throw new UnprocessableEntityException({ message: refusal, code: "over_limit" });
          }
          await recordStaffActionOnConnection(tx, {
            actorId,
            action: "ingest_job.started",
            target: { type: "ingest_job", id: job.id },
            before: null,
            after: {
              scope: job.scope.kind,
              organizations:
                job.scope.kind === "clubs" || job.scope.kind === "season_range"
                  ? (job.scope.orgIds?.length ?? 0)
                  : 0,
              seasonFrom: seasonBoundsOf(job.scope).from,
              seasonTo: seasonBoundsOf(job.scope).to,
              mode: job.mode,
              maxCredits: job.maxCredits,
              pages: job.itemTotal,
              creditsEstimated: job.creditsEstimated,
            },
          });
        },
      );
      jobId = created.id;
    } catch (error) {
      rethrow(error);
    }
    if (!jobId) {
      throw new BadRequestException("The job was not created");
    }
    return this.adminJob(jobId);
  }

  /**
   * A Staff control on a job: the same control the signed API runs, refused when the job's status
   * does not allow it, and recorded in the Staff audit log in the control's own transaction.
   */
  async adminControl(
    actorId: string,
    jobId: string,
    control: IngestJobControl,
  ): Promise<AdminIngestJobRow> {
    try {
      const result = await controlIngestJob(this.pool, jobId, control, async (tx, change) => {
        if (!ADMIN_CONTROL_FROM[control].includes(change.before)) {
          throw new ConflictException({
            message: `A ${change.before.replace("_", " ")} job cannot be ${CONTROL_PAST[control]}.`,
            code: "job_state",
          });
        }
        await recordStaffActionOnConnection(tx, {
          actorId,
          action: `ingest_job.${CONTROL_PAST[control]}`,
          target: { type: "ingest_job", id: jobId },
          before: { status: change.before },
          after:
            change.requeued === undefined
              ? { status: change.after }
              : { status: change.after, requeued: change.requeued },
        });
      });
      if (!result) {
        throw new NotFoundException("Job not found");
      }
    } catch (error) {
      if (error instanceof JobRequestError) {
        throw new ConflictException({
          message: `A job in this state cannot be ${CONTROL_PAST[control]}.`,
          code: error.code,
        });
      }
      throw error;
    }
    return this.adminJob(jobId);
  }

  /** The month's credits for Staff in Admin: the same read the signed API answers. */
  async adminBudget(): Promise<AdminIngestBudget> {
    const budget = await creditBudget(this.pool, monthlyCreditBudget());
    return adminIngestBudgetSchema.parse({
      monthlyBudget: budget.monthlyBudget,
      creditsUsedThisMonth: budget.creditsUsedThisMonth,
      creditsRemainingThisMonth: budget.creditsRemainingThisMonth,
      activeJobs: budget.activeJobs,
    });
  }
}

/** The month's credit budget from the environment; null when none is set. */
function monthlyCreditBudget(): number | null {
  const raw = process.env.INGEST_MONTHLY_CREDIT_BUDGET;
  return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
}

/** A job as Admin shows it. */
function adminJobRow(job: Awaited<ReturnType<typeof getIngestJobForAdmin>> & object) {
  return {
    id: job.id,
    scope: job.scope,
    mode: job.mode,
    status: job.status,
    statusReason: job.statusReason,
    items: job.progress,
    itemTotal: job.itemTotal,
    creditsUsed: job.creditsUsed,
    creditsEstimated: job.creditsEstimated,
    maxCredits: job.maxCredits,
    requestedBy: job.requestedBy,
    requestedByEmail: job.requestedByEmail,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
  };
}

/** The statuses each Staff control is allowed from (ticket 35). */
const ADMIN_CONTROL_FROM: Record<IngestJobControl, readonly string[]> = {
  pause: ["queued", "running"],
  resume: ["paused", "paused_blocked"],
  cancel: ["queued", "running", "paused", "paused_blocked"],
  retry: ["completed", "failed", "cancelled"],
};

const CONTROL_PAST = {
  pause: "paused",
  resume: "resumed",
  cancel: "cancelled",
  retry: "retried",
} as const satisfies Record<IngestJobControl, string>;

/** The month's remaining credits from a budget read; null when no budget is set. */
function remainingOf(budget: Record<string, unknown>): number | null {
  const remaining = budget.creditsRemainingThisMonth;
  return typeof remaining === "number" ? remaining : null;
}

/** Why a job of this estimate cannot start, in a sentence that names the numbers; null if it can. */
function limitRefusal(
  creditsEstimated: number,
  maxCredits: number | undefined,
  remaining: number | null,
): string | null {
  if (maxCredits !== undefined && creditsEstimated > maxCredits) {
    return `This job needs ${creditsEstimated} credits; its cap is ${maxCredits}.`;
  }
  if (remaining !== null && creditsEstimated > remaining) {
    return `This job needs ${creditsEstimated} credits; ${remaining} remain this month.`;
  }
  return null;
}

/** A scope's season bounds, for the audit record. */
function seasonBoundsOf(scope: JobScope): { from: string | null; to: string | null } {
  switch (scope.kind) {
    case "season_range":
      return { from: scope.from, to: scope.to };
    case "clubs":
      return { from: scope.seasonFrom ?? null, to: scope.seasonTo ?? null };
    default:
      return { from: null, to: null };
  }
}
