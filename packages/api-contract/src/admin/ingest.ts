import {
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
    /** "ingest-api" for the signed API, otherwise who started it. */
    requestedBy: z.string().nullable(),
    createdAt: z.string().datetime(),
    startedAt: z.string().datetime().nullable(),
    finishedAt: z.string().datetime().nullable(),
  })
  .strict();

export type AdminIngestJobRow = z.infer<typeof adminIngestJobRowSchema>;

export const adminIngestJobListSchema = z
  .object({ rows: z.array(adminIngestJobRowSchema), total: z.number().int().nonnegative() })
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
