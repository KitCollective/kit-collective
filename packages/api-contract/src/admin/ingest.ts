import {
  INGEST_ISSUE_SEVERITIES,
  INGEST_ISSUE_STAGES,
  INGEST_ITEM_STATUSES,
  INGEST_JOB_MODES,
  INGEST_JOB_SCOPES,
  INGEST_JOB_STATUSES,
} from "@kit/domain";
import { z } from "zod";
import { adminPageQuerySchema } from "./collectors.js";

export const ingestJobStatusSchema = z.enum(INGEST_JOB_STATUSES);
export const ingestItemStatusSchema = z.enum(INGEST_ITEM_STATUSES);

/** The FKA ingest jobs as Staff reads them in Admin, newest first (ticket 34). */
export const adminIngestJobQuerySchema = adminPageQuerySchema.extend({
  status: ingestJobStatusSchema.optional(),
});

export type AdminIngestJobQuery = z.infer<typeof adminIngestJobQuerySchema>;

/** The scope as the job stored it. Admin says it in words. */
export const adminIngestJobScopeSchema = z
  .object({
    kind: z.enum(INGEST_JOB_SCOPES),
    url: z.string().optional(),
    urls: z.array(z.string()).optional(),
    orgIds: z.array(z.string()).optional(),
    seasonFrom: z.string().optional(),
    seasonTo: z.string().optional(),
    /** A season range's bounds. */
    from: z.string().optional(),
    to: z.string().optional(),
  })
  .passthrough();

export const adminIngestJobRowSchema = z
  .object({
    id: z.string().uuid(),
    scope: adminIngestJobScopeSchema,
    mode: z.enum(INGEST_JOB_MODES),
    status: ingestJobStatusSchema,
    statusReason: z.string().nullable(),
    /** Items by state; a state with no items is left out. */
    items: z.record(ingestItemStatusSchema, z.number().int().nonnegative()),
    itemTotal: z.number().int().nonnegative(),
    creditsUsed: z.number().int().nonnegative(),
    creditsEstimated: z.number().int().nonnegative(),
    /** The job's own credit cap; null when it has none. */
    maxCredits: z.number().int().nonnegative().nullable(),
    /** "ingest-api" for the signed API, otherwise the id of the Staff account that started it. */
    requestedBy: z.string().nullable(),
    /** The Staff account's e-mail when Staff started it; null for the signed API or a gone account. */
    requestedByEmail: z.string().email().nullable(),
    createdAt: z.string().datetime(),
    startedAt: z.string().datetime().nullable(),
    finishedAt: z.string().datetime().nullable(),
  })
  .strict();

export type AdminIngestJobRow = z.infer<typeof adminIngestJobRowSchema>;

export const adminIngestJobListSchema = z
  .object({
    rows: z.array(adminIngestJobRowSchema),
    total: z.number().int().nonnegative(),
    /** Every job, whatever the status filter (ticket 47). */
    totalAll: z.number().int().nonnegative(),
    /** Jobs per status, most first, whatever the status filter. */
    facets: z
      .object({
        status: z.array(
          z
            .object({ value: ingestJobStatusSchema, count: z.number().int().nonnegative() })
            .strict(),
        ),
      })
      .strict(),
  })
  .strict();

export type AdminIngestJobList = z.infer<typeof adminIngestJobListSchema>;

/** This month's credits against the budget. The budget is null when none is set. */
export const adminIngestBudgetSchema = z
  .object({
    monthlyBudget: z.number().int().nonnegative().nullable(),
    creditsUsedThisMonth: z.number().int().nonnegative(),
    creditsRemainingThisMonth: z.number().int().nonnegative().nullable(),
    activeJobs: z.number().int().nonnegative(),
  })
  .strict();

export type AdminIngestBudget = z.infer<typeof adminIngestBudgetSchema>;

export const adminIngestJobIdParamSchema = z.object({ id: z.string().uuid() }).strict();

/** The four controls Staff has on a job (ticket 35). */
export const INGEST_JOB_CONTROLS = ["pause", "resume", "cancel", "retry"] as const;
export type IngestJobControl = (typeof INGEST_JOB_CONTROLS)[number];
export const ingestJobControlSchema = z.enum(INGEST_JOB_CONTROLS);

/** A job's pages, newest change first, one state at a time when filtered. */
export const adminIngestJobItemQuerySchema = adminPageQuerySchema.extend({
  status: ingestItemStatusSchema.optional(),
});

export type AdminIngestJobItemQuery = z.infer<typeof adminIngestJobItemQuerySchema>;

export const adminIngestJobItemRowSchema = z
  .object({
    id: z.string().uuid(),
    status: ingestItemStatusSchema,
    url: z.string(),
    externalId: z.string().nullable(),
    attempts: z.number().int().nonnegative(),
    creditsUsed: z.number().int().nonnegative(),
    lastErrorCode: z.string().nullable(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export type AdminIngestJobItemRow = z.infer<typeof adminIngestJobItemRowSchema>;

export const adminIngestJobItemListSchema = z
  .object({ rows: z.array(adminIngestJobItemRowSchema), total: z.number().int().nonnegative() })
  .strict();

export type AdminIngestJobItemList = z.infer<typeof adminIngestJobItemListSchema>;

/** Clubs and national teams by name, to pick a job's scope (ticket 36). */
export const adminIngestOrganizationQuerySchema = z
  .object({ q: z.string().trim().min(1).max(100) })
  .strict();

export const adminIngestOrganizationListSchema = z
  .object({
    rows: z.array(
      z
        .object({
          id: z.string().uuid(),
          kind: z.enum(["club", "national_team"]),
          name: z.string(),
          countryIso: z.string().nullable(),
        })
        .strict(),
    ),
  })
  .strict();

export type AdminIngestOrganizationList = z.infer<typeof adminIngestOrganizationListSchema>;

const seasonLabelSchema = z.string().trim().min(4).max(20);

/** What Staff can start from Admin: clubs and national teams, or a season range. */
export const adminIngestStartScopeSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("clubs"),
      orgIds: z.array(z.string().uuid()).min(1).max(50),
      seasonFrom: seasonLabelSchema.optional(),
      seasonTo: seasonLabelSchema.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("season_range"),
      from: seasonLabelSchema,
      to: seasonLabelSchema,
      orgIds: z.array(z.string().uuid()).max(50).optional(),
    })
    .strict(),
]);

export type AdminIngestStartScope = z.infer<typeof adminIngestStartScopeSchema>;

export const adminIngestStartRequestSchema = z
  .object({
    scope: adminIngestStartScopeSchema,
    mode: z.enum(INGEST_JOB_MODES).default("fetch"),
    maxCredits: z.number().int().positive().optional(),
    dryRun: z.boolean().optional(),
  })
  .strict();

export type AdminIngestStartRequest = z.infer<typeof adminIngestStartRequestSchema>;

/** What a start would take, against the job's cap and the month's remaining budget. */
export const adminIngestStartPreviewSchema = z
  .object({
    pages: z.number().int().nonnegative(),
    creditsEstimated: z.number().int().nonnegative(),
    maxCredits: z.number().int().positive().nullable(),
    creditsRemainingThisMonth: z.number().int().nonnegative().nullable(),
    /** Why a start would be refused, in a sentence; null when it can start. */
    refusal: z.string().nullable(),
  })
  .strict();

export type AdminIngestStartPreview = z.infer<typeof adminIngestStartPreviewSchema>;

export const ingestIssueSeveritySchema = z.enum(INGEST_ISSUE_SEVERITIES);
export const ingestIssueStageSchema = z.enum(INGEST_ISSUE_STAGES);

/** The ingest issues, open unless asked for the resolved ones (ticket 37). */
export const adminIngestIssueQuerySchema = adminPageQuerySchema.extend({
  code: z.string().trim().min(1).max(60).optional(),
  severity: ingestIssueSeveritySchema.optional(),
  stage: ingestIssueStageSchema.optional(),
  open: z.enum(["true", "false"]).default("true"),
});

export type AdminIngestIssueQuery = z.infer<typeof adminIngestIssueQuerySchema>;

export const adminIngestIssueRowSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    /** The code in words. */
    reason: z.string(),
    severity: ingestIssueSeveritySchema,
    stage: ingestIssueStageSchema,
    message: z.string(),
    /** The source page, when the issue is about one. */
    url: z.string().nullable(),
    occurrences: z.number().int().positive(),
    createdAt: z.string().datetime(),
    lastSeenAt: z.string().datetime(),
    /** The FKA team an unmapped team issue names; it can be mapped to a club when it is set. */
    team: z.object({ fkaTeamId: z.string(), name: z.string().nullable() }).strict().nullable(),
    resolvedAt: z.string().datetime().nullable(),
    /** The Staff account's e-mail, "Signed API" or another resolver as stored. */
    resolvedBy: z.string().nullable(),
    resolution: z.string().nullable(),
  })
  .strict();

export type AdminIngestIssueRow = z.infer<typeof adminIngestIssueRowSchema>;

const issueCount = z.number().int().nonnegative();

export const adminIngestIssueListSchema = z
  .object({
    rows: z.array(adminIngestIssueRowSchema),
    total: z.number().int().nonnegative(),
    /** Every issue in the view, whatever the filters (ticket 47). */
    totalAll: issueCount,
    /** Issues in Open and in Resolved under the filters: the Segmented control's counts. */
    views: z.object({ open: issueCount, resolved: issueCount }).strict(),
    /** Each filter's values in the view under the other filters, most first (ticket 47). */
    facets: z
      .object({
        code: z.array(
          z.object({ value: z.string(), label: z.string(), count: issueCount }).strict(),
        ),
        severity: z.array(
          z.object({ value: ingestIssueSeveritySchema, count: issueCount }).strict(),
        ),
        stage: z.array(z.object({ value: ingestIssueStageSchema, count: issueCount }).strict()),
      })
      .strict(),
  })
  .strict();

export type AdminIngestIssueList = z.infer<typeof adminIngestIssueListSchema>;

export const adminIngestIssueIdParamSchema = z.object({ id: z.string().uuid() }).strict();

/** Resolving needs a written resolution; an unmapped team can also name the club it means. */
export const adminIngestIssueResolveRequestSchema = z
  .object({
    resolution: z.string().trim().min(1).max(500),
    organizationId: z.string().uuid().optional(),
  })
  .strict();

export type AdminIngestIssueResolveRequest = z.infer<typeof adminIngestIssueResolveRequestSchema>;

/** Master-data coverage per club or national team (ticket 38). */
export const INGEST_COVERAGE_STATUSES = ["missing", "failed", "complete"] as const;

export const adminIngestCoverageQuerySchema = adminPageQuerySchema.extend({
  status: z.enum(INGEST_COVERAGE_STATUSES).optional(),
  kind: z.enum(["club", "national_team"]).optional(),
  /** ISO 3166 code of the country, e.g. DK or GB-SCT. */
  country: z.string().trim().min(2).max(10).optional(),
  competition: z.string().uuid().optional(),
  seasonFrom: z.string().trim().min(4).max(20).optional(),
  seasonTo: z.string().trim().min(4).max(20).optional(),
});

export type AdminIngestCoverageQuery = z.infer<typeof adminIngestCoverageQuerySchema>;

/** Found: kit pages at the source. Ingested: those linked to a kit. With image: kits that have one. */
const coverageCountsShape = {
  kitsFound: z.number().int().nonnegative(),
  kitsIngested: z.number().int().nonnegative(),
  kitsWithImage: z.number().int().nonnegative(),
  kitsInMasterData: z.number().int().nonnegative(),
  pagesFailed: z.number().int().nonnegative(),
  lastFetchedAt: z.string().datetime().nullable(),
};

export const adminIngestCoverageRowSchema = z
  .object({
    organizationId: z.string().uuid(),
    kind: z.enum(["club", "national_team"]),
    name: z.string().nullable(),
    countryIso: z.string().nullable(),
    ...coverageCountsShape,
    pagesWaiting: z.number().int().nonnegative(),
    seasonsMissing: z.array(z.string()),
  })
  .strict();

export type AdminIngestCoverageRow = z.infer<typeof adminIngestCoverageRowSchema>;

const coverageCount = z.number().int().nonnegative();

export const adminIngestCoverageListSchema = z
  .object({
    rows: z.array(adminIngestCoverageRowSchema),
    total: coverageCount,
    /** Every club and national team under the season range and competition (ticket 47). */
    totalAll: coverageCount,
    /** Each filter's values under the other filters, most first. */
    facets: z
      .object({
        status: z.array(
          z.object({ value: z.enum(INGEST_COVERAGE_STATUSES), count: coverageCount }).strict(),
        ),
        kind: z.array(
          z.object({ value: z.enum(["club", "national_team"]), count: coverageCount }).strict(),
        ),
        /** By ISO 3166 code; the label is null when the country has no name yet. */
        country: z.array(
          z
            .object({ value: z.string(), label: z.string().nullable(), count: coverageCount })
            .strict(),
        ),
      })
      .strict(),
  })
  .strict();

export type AdminIngestCoverageList = z.infer<typeof adminIngestCoverageListSchema>;

export const adminIngestCoverageDrillSchema = z
  .object({
    organization: z
      .object({
        id: z.string().uuid(),
        kind: z.enum(["club", "national_team"]),
        name: z.string().nullable(),
        countryIso: z.string().nullable(),
      })
      .strict(),
    seasons: z.array(
      z
        .object({
          season: z.string(),
          ...coverageCountsShape,
          competitions: z.array(z.string()),
        })
        .strict(),
    ),
  })
  .strict();

export type AdminIngestCoverageDrill = z.infer<typeof adminIngestCoverageDrillSchema>;

export const adminIngestOrganizationIdParamSchema = z.object({ id: z.string().uuid() }).strict();

/** Source values and what they mean in master data (ticket 39). */
export const INGEST_MAPPING_KINDS = ["competition", "manufacturer"] as const;
export const INGEST_MAPPING_VIEWS = ["unmapped", "mapped", "dropped"] as const;

export const adminIngestMappingQuerySchema = adminPageQuerySchema.extend({
  kind: z.enum(INGEST_MAPPING_KINDS).optional(),
  view: z.enum(INGEST_MAPPING_VIEWS).default("unmapped"),
});

export type AdminIngestMappingQuery = z.infer<typeof adminIngestMappingQuerySchema>;

export const adminIngestMappingRowSchema = z
  .object({
    kind: z.enum(INGEST_MAPPING_KINDS),
    /** What a mapping is stored under: the FKA id, or `name:` and the lower-case name. */
    key: z.string(),
    /** The value as the source spells it; null for a stored mapping no issue has named. */
    name: z.string().nullable(),
    fkaId: z.string().nullable(),
    /** Source pages that carry the value. */
    pages: z.number().int().nonnegative(),
    /** Open issues waiting on it. */
    openIssues: z.number().int().nonnegative(),
    mapsTo: z.object({ id: z.string().uuid(), name: z.string().nullable() }).strict().nullable(),
    dropped: z.boolean(),
  })
  .strict();

export type AdminIngestMappingRow = z.infer<typeof adminIngestMappingRowSchema>;

const count = z.number().int().nonnegative();

export const adminIngestMappingListSchema = z
  .object({
    rows: z.array(adminIngestMappingRowSchema),
    total: count,
    /** Values in each view under the kind filter: the Segmented control's counts (ticket 47). */
    views: z.object({ unmapped: count, mapped: count, dropped: count }).strict(),
    /** Values of each kind in the view, without the kind filter; kinds with none left out. */
    facets: z
      .object({
        kind: z.array(z.object({ value: z.enum(INGEST_MAPPING_KINDS), count }).strict()),
      })
      .strict(),
  })
  .strict();

export type AdminIngestMappingList = z.infer<typeof adminIngestMappingListSchema>;

/** What a mapping can mean (ticket 40). */
export const adminIngestMappingTargetQuerySchema = z
  .object({ kind: z.enum(INGEST_MAPPING_KINDS), q: z.string().trim().min(1).max(100) })
  .strict();

export const adminIngestMappingTargetListSchema = z
  .object({
    rows: z.array(z.object({ id: z.string().uuid(), name: z.string() }).strict()),
  })
  .strict();

export type AdminIngestMappingTargetList = z.infer<typeof adminIngestMappingTargetListSchema>;

/** Map a value to a thing of its own kind, or mark it dropped. */
export const adminIngestMappingSaveRequestSchema = z
  .object({
    kind: z.enum(INGEST_MAPPING_KINDS),
    key: z.string().trim().min(1).max(300),
    target: z.discriminatedUnion("type", [
      z.object({ type: z.literal("map"), id: z.string().uuid() }).strict(),
      z.object({ type: z.literal("dropped") }).strict(),
    ]),
  })
  .strict();

export type AdminIngestMappingSaveRequest = z.infer<typeof adminIngestMappingSaveRequestSchema>;

export const adminIngestMappingSaveResultSchema = z
  .object({
    /** Open issues that waited on the value and are now resolved. */
    issuesResolved: z.number().int().nonnegative(),
    /** Their source pages, queued to be parsed again; it costs no credits. */
    pagesQueued: z.number().int().nonnegative(),
    /** The reparse job, when one was queued. */
    jobId: z.string().uuid().nullable(),
  })
  .strict();

export type AdminIngestMappingSaveResult = z.infer<typeof adminIngestMappingSaveResultSchema>;
