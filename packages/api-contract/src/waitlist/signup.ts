import { z } from "zod";

/** Where on the public site a signup came from, e.g. `hero` or `closing`. */
export const WAITLIST_SOURCE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

/** Signups one IP address may make per window. `WAITLIST_SIGNUP_CAP` overrides it. */
export const WAITLIST_SIGNUP_CAP = 10;

export const waitlistSignupRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    source: z.string().regex(WAITLIST_SOURCE_PATTERN),
  })
  .strict();

export type WaitlistSignupRequest = z.infer<typeof waitlistSignupRequestSchema>;
