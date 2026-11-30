import { MAX_USER_JERSEY_NOTES_LENGTH } from "@kit/domain";
import { z } from "zod";

/** Body for `PATCH /v1/collection/jerseys/{id}/story`. A field left out stays as it is. */
export const collectionStoryPatchSchema = z
  .object({
    signed: z.boolean().optional(),
    /** The story. Empty or null removes it. */
    notes: z.string().trim().max(MAX_USER_JERSEY_NOTES_LENGTH).nullable().optional(),
  })
  .strict()
  .refine((body) => body.signed !== undefined || body.notes !== undefined, {
    message: "signed or notes is required",
  });

export type CollectionStoryPatch = z.infer<typeof collectionStoryPatchSchema>;
