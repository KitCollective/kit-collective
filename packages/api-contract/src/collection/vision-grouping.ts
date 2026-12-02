import { z } from "zod";

export const VISION_JOB_KINDS = ["identity", "grouping"] as const;
export type VisionJobKind = (typeof VISION_JOB_KINDS)[number];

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

export const visionGroupingGroupSchema = z
  .object({
    photoIds: z.array(z.string().uuid()).min(1),
    confidence: z.number().min(0).max(100).optional(),
  })
  .strict();

export const visionGroupingSuggestionsSchema = z
  .object({
    groups: z.array(visionGroupingGroupSchema).min(1),
  })
  .strict();

export type VisionGroupingPhoto = z.infer<typeof visionGroupingPhotoSchema>;
export type VisionGroupingSuggestRequest = z.infer<typeof visionGroupingSuggestRequestSchema>;
export type VisionGroupingGroup = z.infer<typeof visionGroupingGroupSchema>;
export type VisionGroupingSuggestions = z.infer<typeof visionGroupingSuggestionsSchema>;
