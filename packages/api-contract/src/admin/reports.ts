import { REPORT_OUTCOMES, REPORT_STATUSES } from "@kit/domain";
import { z } from "zod";
import {
  adminCollectorJerseyListSchema,
  adminCollectorJerseyRowSchema,
  adminPageQuerySchema,
  adminSuspensionSchema,
} from "./collectors.js";

export type { ReportOutcome, ReportStatus } from "@kit/domain";
export { REPORT_OUTCOMES, REPORT_STATUSES };

export const reportStatusSchema = z.enum(REPORT_STATUSES);
export const reportOutcomeSchema = z.enum(REPORT_OUTCOMES);

/** The Staff queue of reports, newest first. Shows open reports unless a status is given. */
export const adminReportQuerySchema = adminPageQuerySchema.extend({
  status: reportStatusSchema.default("open"),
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
