import {
  type AdminIngestBudget,
  type AdminIngestCoverageDrill,
  type AdminIngestCoverageList,
  type AdminIngestCoverageQuery,
  type AdminIngestIssueList,
  type AdminIngestIssueQuery,
  type AdminIngestIssueResolveRequest,
  type AdminIngestJobItemList,
  type AdminIngestJobItemQuery,
  type AdminIngestJobList,
  type AdminIngestJobQuery,
  type AdminIngestJobRow,
  type AdminIngestMappingList,
  type AdminIngestMappingQuery,
  type AdminIngestMappingSaveRequest,
  type AdminIngestMappingSaveResult,
  type AdminIngestMappingTargetList,
  type AdminIngestOrganizationList,
  type AdminIngestStartPreview,
  type AdminIngestStartRequest,
  adminIngestBudgetSchema,
  adminIngestCoverageDrillSchema,
  adminIngestCoverageListSchema,
  adminIngestIssueListSchema,
  adminIngestJobItemListSchema,
  adminIngestJobListSchema,
  adminIngestJobRowSchema,
  adminIngestMappingListSchema,
  adminIngestMappingSaveResultSchema,
  adminIngestMappingTargetListSchema,
  adminIngestOrganizationListSchema,
  adminIngestStartPreviewSchema,
  type IngestJobControl,
} from "@kit/api-contract";
import {
  type ClubOverviewFilter,
  type ConnectionSource,
  canonicalSeasonLabel,
  clubDetail,
  clubsOverview,
  clubsOverviewPage,
  controlIngestJob,
  countCoverage,
  countIssues,
  countMappings,
  createIngestJob,
  createIngestJobIn,
  creditBudget,
  getIngestJob,
  getIngestJobForAdmin,
  ISSUE_CODES,
  inTransaction,
  issueSummary,
  type JobControlAction,
  type JobMode,
  JobRequestError,
  type JobScope,
  kitsWithImageByOrganization,
  kitsWithImageBySeason,
  listIngestJobItems,
  listIngestJobItemsPage,
  listIngestJobs,
  listIngestJobsPage,
  listIssues,
  listIssuesPage,
  listMappings,
  MAX_URLS_PER_REQUEST,
  parseJobScope,
  resolveIssue,
  searchOrganizations,
  sha256Hex,
} from "@kit/ingest-core";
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
    return adminIngestJobListSchema.parse({
      total: page.total,
      totalAll: page.totalAll,
      facets: { status: page.statuses },
      rows: page.rows.map(adminJobRow),
    });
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

  /** The ingest issues for Staff in Admin, with the open count per code (ticket 37). */
  async adminIssues(query: AdminIngestIssueQuery): Promise<AdminIngestIssueList> {
    const filter = {
      code: query.code,
      severity: query.severity,
      stage: query.stage,
      open: query.open === "true",
    };
    const [page, counts] = await Promise.all([
      listIssuesPage(this.pool, { ...filter, limit: query.limit, offset: query.offset }),
      countIssues(this.pool, filter),
    ]);
    return adminIngestIssueListSchema.parse({
      total: page.total,
      totalAll: counts.totalAll,
      views: counts.views,
      facets: {
        ...counts.facets,
        code: counts.facets.code.map((facet) => ({ ...facet, label: issueReason(facet.value) })),
      },
      rows: page.rows.map((row) => ({
        id: row.id,
        code: row.code,
        reason: issueReason(row.code),
        severity: row.severity,
        stage: row.stage,
        message: row.message,
        url: row.url,
        occurrences: row.occurrences,
        createdAt: row.createdAt,
        lastSeenAt: row.lastSeenAt,
        team: issueTeam(row.code, row.details),
        resolvedAt: row.resolvedAt,
        resolvedBy:
          row.resolvedByEmail ?? (row.resolvedBy === "ingest-api" ? "Signed API" : row.resolvedBy),
        resolution: row.resolution,
      })),
    });
  }

  /**
   * Staff resolves an open issue with a written resolution, and for an unmapped team can name the
   * club it means, which is written as the mapping the next run uses. The resolve, the mapping and
   * the audit record are one transaction.
   */
  async adminResolveIssue(
    actorId: string,
    issueId: string,
    request: AdminIngestIssueResolveRequest,
  ): Promise<void> {
    await inTransaction(this.pool, async (tx) => {
      const found = await tx.query<{ code: string; details: unknown }>(
        "SELECT code, details FROM ingest_issue WHERE id = $1 AND resolved_at IS NULL FOR UPDATE",
        [issueId],
      );
      const issue = found.rows[0];
      if (!issue) {
        throw new NotFoundException("Open issue not found");
      }
      let mapping:
        | { source: string; entityKind: string; externalId: string; internalId: string }
        | undefined;
      if (request.organizationId) {
        const team = issueTeam(issue.code, issue.details);
        if (!team) {
          throw new BadRequestException("This issue names no team to map to a club.");
        }
        const organization = await tx.query("SELECT 1 FROM organization WHERE id = $1", [
          request.organizationId,
        ]);
        if (organization.rows.length === 0) {
          throw new BadRequestException("That club or national team does not exist.");
        }
        mapping = {
          source: "fka",
          entityKind: "organization",
          externalId: team.fkaTeamId,
          internalId: request.organizationId,
        };
      }
      await resolveIssue(tx, issueId, {
        resolvedBy: actorId,
        resolution: request.resolution,
        mapping,
      });
      await recordStaffActionOnConnection(tx, {
        actorId,
        action: "ingest_issue.resolved",
        target: { type: "ingest_issue", id: issueId },
        before: { code: issue.code, open: true },
        after: mapping
          ? { open: false, organizationId: mapping.internalId, fkaTeamId: mapping.externalId }
          : { open: false },
        reason: request.resolution,
      });
    });
  }

  /**
   * Coverage per club or national team for Staff in Admin (ticket 38): the signed API's club
   * overview with how many kits have an image, paged with a total.
   */
  async adminCoverage(query: AdminIngestCoverageQuery): Promise<AdminIngestCoverageList> {
    for (const label of [query.seasonFrom, query.seasonTo]) {
      if (label && !canonicalSeasonLabel(label)) {
        throw new BadRequestException(`Unknown season ${label}; write it as 2010/11.`);
      }
    }
    const filter = {
      status: query.status,
      kind: query.kind,
      countryIso: query.country,
      competitionId: query.competition,
      seasonFrom: query.seasonFrom,
      seasonTo: query.seasonTo,
    };
    const [page, counts] = await Promise.all([
      clubsOverviewPage(this.pool, { ...filter, limit: query.limit, offset: query.offset }),
      countCoverage(this.pool, filter),
    ]);
    const images = await kitsWithImageByOrganization(
      this.pool,
      page.rows.map((row) => row.organizationId),
      { seasonFrom: query.seasonFrom, seasonTo: query.seasonTo },
    );
    return adminIngestCoverageListSchema.parse({
      total: page.total,
      totalAll: counts.totalAll,
      facets: { status: counts.status, kind: counts.kind, country: counts.country },
      rows: page.rows.map((row) => ({
        organizationId: row.organizationId,
        kind: row.kind,
        name: row.name,
        countryIso: row.countryIso,
        kitsFound: row.urlsExpected,
        kitsIngested: row.urlsValidated,
        kitsWithImage: images.get(row.organizationId) ?? 0,
        kitsInMasterData: row.kitsInMasterData,
        pagesFailed: row.urlsFailed,
        lastFetchedAt: row.lastScrapedAt,
        pagesWaiting: row.urlsPending,
        seasonsMissing: row.seasonsMissing,
      })),
    });
  }

  /** One club's or national team's coverage per season (ticket 38). */
  async adminCoverageDrill(organizationId: string): Promise<AdminIngestCoverageDrill> {
    const detail = await clubDetail(this.pool, organizationId);
    if (!detail) {
      throw new NotFoundException("Club or national team not found");
    }
    const images = await kitsWithImageBySeason(this.pool, organizationId);
    const organization = detail.organization;
    return adminIngestCoverageDrillSchema.parse({
      organization: {
        id: organization.organizationId,
        kind: organization.kind,
        name: organization.name ?? null,
        countryIso: organization.countryIso ?? null,
      },
      seasons: detail.seasons.map((season) => {
        const label = String(season.season);
        const last = season.lastScrapedAt;
        return {
          season: label,
          kitsFound: season.urlsExpected,
          kitsIngested: season.urlsValidated,
          kitsWithImage: images.get(label) ?? 0,
          kitsInMasterData: season.kitsInMasterData,
          pagesFailed: season.urlsFailed,
          lastFetchedAt: last instanceof Date ? last.toISOString() : (last ?? null),
          competitions: Array.isArray(season.competitions) ? season.competitions.map(String) : [],
        };
      }),
    });
  }

  /** Source values and what they mean, most-carried first (ticket 39). */
  async adminMappings(query: AdminIngestMappingQuery): Promise<AdminIngestMappingList> {
    const filter = { kind: query.kind, view: query.view };
    const [list, counts] = await Promise.all([
      listMappings(this.pool, { ...filter, limit: query.limit, offset: query.offset }),
      countMappings(this.pool, filter),
    ]);
    return adminIngestMappingListSchema.parse({
      ...list,
      views: counts.views,
      facets: { kind: counts.kinds },
    });
  }

  /** Competitions or manufacturers by name, to map a value to (ticket 40). */
  async adminMappingTargets(
    kind: "competition" | "manufacturer",
    q: string,
  ): Promise<AdminIngestMappingTargetList> {
    const pattern = `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const result =
      kind === "competition"
        ? await this.pool.query<{ id: string; name: string }>(
            "SELECT id, name FROM competition WHERE name ILIKE $1 ORDER BY name, id LIMIT 20",
            [pattern],
          )
        : await this.pool.query<{ id: string; name: string }>(
            `SELECT DISTINCT ON (m.id) m.id, cl.text AS name
             FROM manufacturer m
             JOIN catalog_label cl ON cl.entity_type = 'manufacturer' AND cl.entity_id = m.id
               AND cl.kind = 'label'
             WHERE cl.text ILIKE $1
             ORDER BY m.id, CASE cl.locale WHEN 'en' THEN 0 WHEN 'mul' THEN 1 ELSE 2 END
             LIMIT 20`,
            [pattern],
          );
    return adminIngestMappingTargetListSchema.parse({
      rows: [...result.rows].sort((a, b) => a.name.localeCompare(b.name)),
    });
  }

  /**
   * Staff maps a source value to a competition or manufacturer, or marks it dropped (ticket 40).
   * One transaction stores the mapping, resolves the open issues that waited on the value, queues
   * their pages to be parsed again (no credits), makes a manufacturer value an alias of the
   * manufacturer, and records it in the audit log.
   */
  async adminSaveMapping(
    actorId: string,
    request: AdminIngestMappingSaveRequest,
  ): Promise<AdminIngestMappingSaveResult> {
    const code = request.kind === "competition" ? "unmapped_competition" : "unmapped_manufacturer";
    const targetId = request.target.type === "map" ? request.target.id : null;
    return inTransaction(this.pool, async (tx) => {
      if (targetId) {
        const target =
          request.kind === "competition"
            ? await tx.query("SELECT 1 FROM competition WHERE id = $1", [targetId])
            : await tx.query("SELECT 1 FROM manufacturer WHERE id = $1", [targetId]);
        if (target.rows.length === 0) {
          throw new BadRequestException(`That is not a ${request.kind} in master data.`);
        }
      }
      const before = await tx.query<{ internal_id: string | null; dropped: boolean }>(
        `SELECT internal_id, dropped FROM external_ref
         WHERE source = 'fka' AND entity_kind = $1 AND external_id = $2 FOR UPDATE`,
        [request.kind, request.key],
      );
      const saved = await tx.query<{ id: string }>(
        `INSERT INTO external_ref (source, entity_kind, external_id, internal_id, dropped)
         VALUES ('fka', $1, $2, $3, $4)
         ON CONFLICT (source, entity_kind, external_id)
           DO UPDATE SET internal_id = EXCLUDED.internal_id, dropped = EXCLUDED.dropped
         RETURNING id`,
        [request.kind, request.key, targetId, targetId === null],
      );
      const resolved = await tx.query<{ source_url_id: string | null; name: string | null }>(
        `UPDATE ingest_issue SET resolved_at = now(), resolved_by = $1, resolution = $2
         WHERE resolved_at IS NULL AND code = $3 AND details ? 'name'
           AND COALESCE(NULLIF(details->>'fkaId', ''), 'name:' || lower(details->>'name')) = $4
         RETURNING source_url_id, details->>'name' AS name`,
        [actorId, targetId ? "Mapped in Admin" : "Dropped in Admin", code, request.key],
      );
      const pageIds = [
        ...new Set(resolved.rows.map((row) => row.source_url_id).filter((id) => id !== null)),
      ];
      let jobId: string | null = null;
      let pagesQueued = 0;
      if (pageIds.length > 0) {
        const urls = await tx.query<{ url: string }>(
          "SELECT url FROM source_url WHERE id = ANY($1::uuid[]) ORDER BY url",
          [pageIds],
        );
        for (let start = 0; start < urls.rows.length; start += MAX_URLS_PER_REQUEST) {
          const chunk = urls.rows.slice(start, start + MAX_URLS_PER_REQUEST).map((row) => row.url);
          try {
            const job = await createIngestJobIn(tx, {
              scope: { kind: "urls", urls: chunk },
              mode: "reparse",
              requestedBy: actorId,
            });
            jobId ??= job.id;
            pagesQueued += job.itemTotal;
          } catch (error) {
            // A page with no archived copy cannot be parsed again; it waits for the next fetch.
            if (!(error instanceof JobRequestError && error.code === "empty_scope")) {
              throw error;
            }
          }
        }
      }
      if (request.kind === "manufacturer" && targetId) {
        const names = new Set(
          resolved.rows.map((row) => row.name).filter((name): name is string => Boolean(name)),
        );
        if (names.size === 0) {
          const named = await tx.query<{ name: string }>(
            `SELECT details->>'name' AS name FROM ingest_issue
             WHERE code = $1 AND details ? 'name'
               AND COALESCE(NULLIF(details->>'fkaId', ''), 'name:' || lower(details->>'name')) = $2
             LIMIT 1`,
            [code, request.key],
          );
          for (const row of named.rows) {
            names.add(row.name);
          }
        }
        for (const name of names) {
          await tx.query(
            `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text, source)
             SELECT 'manufacturer', $1, 'mul', 'alias', $2, 'admin'
             WHERE NOT EXISTS (
               SELECT 1 FROM catalog_label
               WHERE entity_type = 'manufacturer' AND entity_id = $1 AND kind = 'alias'
                 AND lower(text) = lower($2))`,
            [targetId, name],
          );
        }
      }
      const prior = before.rows[0];
      await recordStaffActionOnConnection(tx, {
        actorId,
        action: "ingest_mapping.saved",
        target: { type: "ingest_mapping", id: saved.rows[0]?.id ?? null },
        before: prior ? { mapsTo: prior.internal_id, dropped: prior.dropped } : null,
        after: {
          kind: request.kind,
          key: request.key,
          mapsTo: targetId,
          dropped: targetId === null,
          issuesResolved: resolved.rows.length,
          pagesQueued,
        },
      });
      return adminIngestMappingSaveResultSchema.parse({
        issuesResolved: resolved.rows.length,
        pagesQueued,
        jobId,
      });
    });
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

/** An issue code in words; an unknown code is shown as it is. */
function issueReason(code: string): string {
  const known = Object.entries(ISSUE_CODES).find(([key]) => key === code);
  return known ? known[1] : code;
}

/** The FKA team an unmapped team issue names, when its details carry the team's id. */
function issueTeam(
  code: string,
  details: unknown,
): { fkaTeamId: string; name: string | null } | null {
  if (code !== "unmapped_team" && code !== "unmapped_organization") {
    return null;
  }
  if (typeof details !== "object" || details === null || !("fkaTeamId" in details)) {
    return null;
  }
  const id = details.fkaTeamId;
  if (typeof id !== "string" && typeof id !== "number") {
    return null;
  }
  const name =
    "teamName" in details && typeof details.teamName === "string" ? details.teamName : null;
  return { fkaTeamId: String(id), name };
}
