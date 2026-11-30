import { z } from "zod";

/** The most UserJerseys one request removes. A bulk session is far below this. */
export const MAX_COLLECTION_DELETE_BATCH = 100;

/**
 * Undo of a whole saved batch: one request deletes the Collector's own UserJerseys named
 * here. An id that is gone already, or is not theirs, is left alone, so a retry after a
 * failure or a lost response finishes the batch.
 */
export const collectionDeleteBatchSchema = z
  .object({
    jerseyIds: z.array(z.string().uuid()).min(1).max(MAX_COLLECTION_DELETE_BATCH),
  })
  .strict();

export type CollectionDeleteBatch = z.infer<typeof collectionDeleteBatchSchema>;
