import { z } from "zod";
import { VISION_JOB_TYPES } from "../collection/vision-grouping.js";
import { adminVisionViewsSchema } from "./vision-labels.js";

const count = z.number().int().nonnegative();

/**
 * A Vision job that failed its last try (ADR-0093). Only what says why it failed: never its
 * payload, photo keys, model text or Collector.
 */
export const adminVisionFailedJobRowSchema = z
  .object({
    jobId: z.string().uuid(),
    type: z.enum(VISION_JOB_TYPES),
    /** `http_<status>`, `timeout`, `network`, `error` or `stale`; null on a row failed before the queue. */
    code: z.string().min(1).nullable(),
    attempts: count,
    createdAt: z.string().datetime(),
    /** When it failed. */
    updatedAt: z.string().datetime(),
  })
  .strict();

export type AdminVisionFailedJobRow = z.infer<typeof adminVisionFailedJobRowSchema>;

/** Failed Vision jobs, the last to fail first. */
export const adminVisionFailedJobListSchema = z
  .object({
    total: count,
    totalAll: count,
    views: adminVisionViewsSchema,
    rows: z.array(adminVisionFailedJobRowSchema),
  })
  .strict();

export type AdminVisionFailedJobList = z.infer<typeof adminVisionFailedJobListSchema>;

export const adminVisionFailedJobQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  })
  .strict();

export type AdminVisionFailedJobQuery = z.infer<typeof adminVisionFailedJobQuerySchema>;
