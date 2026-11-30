import { z } from "zod";
import { handleSchema } from "./profile.js";

export const identityBlockedCollectorSchema = z
  .object({
    collectorId: z.string().uuid(),
    handle: handleSchema,
  })
  .strict();

export type IdentityBlockedCollector = z.infer<typeof identityBlockedCollectorSchema>;

/** The Collectors the caller blocked, newest first. Who blocked the caller is never listed. */
export const identityBlockedCollectorsSchema = z
  .object({
    collectors: z.array(identityBlockedCollectorSchema),
  })
  .strict();

export type IdentityBlockedCollectors = z.infer<typeof identityBlockedCollectorsSchema>;
