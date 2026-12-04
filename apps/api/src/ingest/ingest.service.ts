import {
  type AdminIngestBudget,
  type AdminIngestJobList,
  type AdminIngestJobQuery,
  adminIngestBudgetSchema,
  adminIngestJobListSchema,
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
  issueSummary,
  type JobControlAction,
  type JobMode,
  JobRequestError,
  listIngestJobItems,
  listIngestJobs,
  listIngestJobsPage,
  listIssues,
  parseJobScope,
  resolveIssue,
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
    return adminIngestJobListSchema.parse({
      total: page.total,
      rows: page.rows.map((job) => ({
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
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        finishedAt: job.finishedAt,
      })),
    });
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
