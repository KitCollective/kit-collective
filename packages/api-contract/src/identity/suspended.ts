import { z } from "zod";

/**
 * The answer when a Suspended User (ADR-0074) tries to sign in, or calls with a session that
 * slipped through. The app shows its own text for the code; the message is for logs.
 */
export const identityAccountSuspendedErrorSchema = z
  .object({
    code: z.literal("ACCOUNT_SUSPENDED"),
    message: z.string().min(1),
  })
  .strict();

export type IdentityAccountSuspendedError = z.infer<typeof identityAccountSuspendedErrorSchema>;
