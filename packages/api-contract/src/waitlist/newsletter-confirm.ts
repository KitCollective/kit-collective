import { z } from "zod";

/** Presses of the confirm button one IP address may make per window. */
export const NEWSLETTER_CONFIRM_CAP = 20;

/** The token from the fragment of the confirmation link. Any string that fits is looked up. */
export const newsletterConfirmRequestSchema = z
  .object({ token: z.string().min(1).max(256) })
  .strict();

export type NewsletterConfirmRequest = z.infer<typeof newsletterConfirmRequestSchema>;

/** `expired` covers every link that no longer works, an unknown one included. */
export const newsletterConfirmResponseSchema = z
  .object({ status: z.enum(["confirmed", "expired"]) })
  .strict();

export type NewsletterConfirmResponse = z.infer<typeof newsletterConfirmResponseSchema>;
