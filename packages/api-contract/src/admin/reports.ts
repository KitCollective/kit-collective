import { REPORT_OUTCOMES, REPORT_STATUSES } from "@kit/domain";
import { z } from "zod";
import {
  adminCollectorJerseyListSchema,
  adminCollectorJerseyRowSchema,
  adminPageQuerySchema,
  adminSuspensionSchema,
  SORT_DIRECTIONS,
} from "./collectors.js";

export type { ReportOutcome, ReportStatus } from "@kit/domain";
export { REPORT_OUTCOMES, REPORT_STATUSES };

export const reportStatusSchema = z.enum(REPORT_STATUSES);
export const reportOutcomeSchema = z.enum(REPORT_OUTCOMES);

/** The report queue's sort: how long a report has been open (ticket 45). */
export const ADMIN_REPORT_SORTS = ["open_for"] as const;
/**
 * Whether the reporter wrote a reason. Reasons are free text; there is no closed list of report
 * reasons yet, so this is what a filter on reason can count (ticket 45).
 */
export const ADMIN_REPORT_REASON_VALUES = ["written", "none"] as const;
/** Where a report was filed from: a profile, a jersey or a Conversation. */
export const ADMIN_REPORT_ORIGINS = ["profile", "jersey", "conversation"] as const;

/**
 * The Staff queue of reports. Shows open reports unless a status is given, newest first unless a
 * sort is given. `q` matches either Collector's handle and the reason.
 */
export const adminReportQuerySchema = adminPageQuerySchema.extend({
  status: reportStatusSchema.default("open"),
  q: z.string().trim().optional(),
  sort: z.enum(ADMIN_REPORT_SORTS).optional(),
  direction: z.enum(SORT_DIRECTIONS).default("asc"),
  /** Filters: values within one are OR, filters are AND. */
  reason: z.array(z.enum(ADMIN_REPORT_REASON_VALUES)).default([]),
  from: z.array(z.enum(ADMIN_REPORT_ORIGINS)).default([]),
});

export type AdminReportQuery = z.infer<typeof adminReportQuerySchema>;

/** `email` and `handle` are null once that Collector deleted their account; the report stays. */
const reportPartySchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email().nullable(),
    handle: z.string().nullable(),
  })
  .strict();

export const adminReportRowSchema = z
  .object({
    id: z.string().uuid(),
    createdAt: z.string().datetime(),
    reporter: reportPartySchema,
    reported: reportPartySchema,
    reason: z.string().nullable(),
    /** The Conversation the report was filed from, or null when it was filed from a profile. */
    conversationId: z.string().uuid().nullable(),
    /**
     * The jersey the report was filed from, or null when it was filed from a profile or a
     * Conversation. `row` is null once the jersey is gone.
     */
    userJersey: z
      .object({ id: z.string().uuid(), row: adminCollectorJerseyRowSchema.nullable() })
      .strict()
      .nullable(),
    status: reportStatusSchema,
    /** Who closed it. `email` is null once that Staff account is deleted. */
    closedBy: z
      .object({ id: z.string().uuid(), email: z.string().email().nullable() })
      .strict()
      .nullable(),
    closedAt: z.string().datetime().nullable(),
    note: z.string().nullable(),
  })
  .strict();

export type AdminReportRow = z.infer<typeof adminReportRowSchema>;

export const adminReportListSchema = z
  .object({ rows: z.array(adminReportRowSchema), total: z.number().int().nonnegative() })
  .strict();

export type AdminReportList = z.infer<typeof adminReportListSchema>;

const count = z.number().int().nonnegative();

/** The report queue on the data table: the page, its views and the filters' counts (ticket 45). */
export const adminReportTableSchema = z
  .object({
    /** Rows matching the search, the filters and the status. */
    total: count,
    /** Every report, whatever the search, filters and status. */
    totalAll: count,
    /** Rows matching the search and the filters under each status. */
    views: z.object({ open: count, actioned: count, dismissed: count }).strict(),
    /** Each filter's values with their count under the search, the status and the other filter. */
    facets: z
      .object({
        reason: z.array(z.object({ value: z.enum(ADMIN_REPORT_REASON_VALUES), count }).strict()),
        from: z.array(z.object({ value: z.enum(ADMIN_REPORT_ORIGINS), count }).strict()),
      })
      .strict(),
    rows: z.array(adminReportRowSchema),
  })
  .strict();

export type AdminReportTable = z.infer<typeof adminReportTableSchema>;

export const adminReportIdParamSchema = z.object({ id: z.string().uuid() }).strict();

/** Closing a report needs an outcome and a note, which the audit record keeps as its reason. */
export const adminReportCloseRequestSchema = z
  .object({
    outcome: reportOutcomeSchema,
    note: z.string().trim().min(1).max(500),
  })
  .strict();

export type AdminReportCloseRequest = z.infer<typeof adminReportCloseRequestSchema>;

/**
 * One report with what Staff needs to decide it: the reported Collector as other Collectors see
 * them (no e-mail or phone), their UserJerseys other Collectors can see, and earlier reports
 * about them.
 */
export const adminReportDrillSchema = z
  .object({
    report: adminReportRowSchema,
    reported: z
      .object({
        id: z.string().uuid(),
        handle: z.string(),
        aboutMe: z.string().nullable(),
        countryLabel: z.string().nullable(),
        /** Only when the Collector shows their city. */
        city: z.string().nullable(),
        /** Admin reads it with the bearer; null without an avatar. */
        avatarPath: z.string().nullable(),
        suspended: adminSuspensionSchema.nullable(),
      })
      .strict()
      /** Null once the reported Collector deleted their account; the report stays. */
      .nullable(),
    jerseys: adminCollectorJerseyListSchema,
    earlierReports: adminReportListSchema,
  })
  .strict();

export type AdminReportDrill = z.infer<typeof adminReportDrillSchema>;
