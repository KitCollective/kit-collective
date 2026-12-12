import { z } from "zod";

export const VISION_JOB_KINDS = ["identity", "grouping"] as const;
export type VisionJobKind = (typeof VISION_JOB_KINDS)[number];

/**
 * The Vision queue's job types (ADR-0093). The type follows from the row's `kind`, so the table
 * needs no column; a stack read is an `identity` row, so it is an `identify` job.
 */
export const VISION_JOB_TYPES = ["group", "identify"] as const;
export type VisionJobType = (typeof VISION_JOB_TYPES)[number];

export const VISION_JOB_TYPE_OF_KIND = {
  grouping: "group",
  identity: "identify",
} as const satisfies Record<VisionJobKind, VisionJobType>;

/** Vision job lifecycle on VisionLog.status. */
export const VISION_JOB_STATUSES = ["pending", "ready", "failed", "noop"] as const;
export type VisionJobStatus = (typeof VISION_JOB_STATUSES)[number];

/**
 * New photos per grouping model call. One call for a whole bulk add outran the model's
 * time limit (89 photos took 18.5 s, 20 photos 3.5-4 s on `gemini-3.5-flash-lite`), so the
 * API sorts a large pile in calls of this size, one after another. The app scales its wait by it.
 */
export const VISION_GROUPING_CHUNK_SIZE = 20;

export const visionGroupingPhotoSchema = z
  .object({
    photoId: z.string().uuid(),
    contentBase64: z.string().min(1),
  })
  .strict();

export const visionGroupingPriorGroupSchema = z
  .object({
    photoIds: z.array(z.string().uuid()).min(1),
  })
  .strict();

export const visionGroupingSuggestRequestSchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    photos: z.array(visionGroupingPhotoSchema).min(1),
    priorGroups: z.array(visionGroupingPriorGroupSchema).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.photos.length < 2 && (value.priorGroups?.length ?? 0) === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Grouping needs at least two photos, or one new photo plus priorGroups",
        path: ["photos"],
      });
    }
  });

/**
 * Photos per upload batch of a grouping job fed in batches (open, append, finish). A photo is
 * sent at `VISION_GROUPING_UPLOAD_MAX_EDGE`, about 0.3 MB, so a batch stays near 2 MB of base64.
 */
export const VISION_GROUPING_UPLOAD_BATCH_SIZE = 5;

/**
 * Long edge of a photo uploaded for grouping. The size identity reading uses, so the server can
 * read a stack without the phone; the server makes it small again for the grouping call.
 */
export const VISION_GROUPING_UPLOAD_MAX_EDGE = 1536;

/** `POST /v1/collection/vision/grouping/jobs`: an empty grouping job that photos are added to. */
export const visionGroupingOpenRequestSchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    priorGroups: z.array(visionGroupingPriorGroupSchema).optional(),
  })
  .strict();

/** `POST /v1/collection/vision/grouping/jobs/:jobId/photos`: one batch of photos. */
export const visionGroupingAppendRequestSchema = z
  .object({
    photos: z.array(visionGroupingPhotoSchema).min(1).max(VISION_GROUPING_UPLOAD_BATCH_SIZE),
  })
  .strict();

export const visionGroupingAppendResponseSchema = z
  .object({
    /** Photos the job has so far; a photo sent again counts once. */
    uploaded: z.number().int().min(0),
  })
  .strict();

/** `POST /v1/collection/vision/grouping/jobs/:jobId/finish`: no more photos come. */
export const visionGroupingFinishRequestSchema = z.object({}).strict();

/**
 * The identity read of one stack of a grouping job fed in batches. The server starts it as soon
 * as the stack is grouped; `jobId` is an identity job (`GET /v1/collection/vision/jobs/:jobId`)
 * with the suggestions once `status` is `ready`. `failed` and `noop` are final too.
 */
export const visionGroupingStackReadSchema = z
  .object({
    jobId: z.string().uuid(),
    status: z.enum(VISION_JOB_STATUSES),
  })
  .strict();

export const visionGroupingGroupSchema = z
  .object({
    photoIds: z.array(z.string().uuid()).min(1),
    confidence: z.number().min(0).max(100).optional(),
    /**
     * Only on a job fed in batches, and only once the stack is read or being read. A stack that
     * may still grow, or one of the Collector's earlier shirts, has none.
     */
    read: visionGroupingStackReadSchema.optional(),
  })
  .strict();

export const visionGroupingSuggestionsSchema = z
  .object({
    groups: z.array(visionGroupingGroupSchema).min(1),
  })
  .strict();

export type VisionGroupingPhoto = z.infer<typeof visionGroupingPhotoSchema>;
export type VisionGroupingSuggestRequest = z.infer<typeof visionGroupingSuggestRequestSchema>;
export type VisionGroupingStackRead = z.infer<typeof visionGroupingStackReadSchema>;
export type VisionGroupingGroup = z.infer<typeof visionGroupingGroupSchema>;
export type VisionGroupingSuggestions = z.infer<typeof visionGroupingSuggestionsSchema>;
export type VisionGroupingOpenRequest = z.infer<typeof visionGroupingOpenRequestSchema>;
export type VisionGroupingAppendRequest = z.infer<typeof visionGroupingAppendRequestSchema>;
export type VisionGroupingAppendResponse = z.infer<typeof visionGroupingAppendResponseSchema>;
