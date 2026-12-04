import { AUTH_DETECTION_SEVERITIES, AUTH_DETECTION_STATES, AUTH_EVENT_KINDS } from "@kit/domain";
import { z } from "zod";
import { identityLinkedProviderSchema } from "../identity/account.js";
import { authEventKindSchema } from "../identity/auth-events.js";
import { adminPageQuerySchema, SORT_DIRECTIONS } from "./collectors.js";

const count = z.number().int().nonnegative();

/** Who an Auth event or a detection names: null when it names no User, or one deleted since. */
const adminAuthUserSchema = z
  .object({ id: z.string().uuid(), handle: z.string(), email: z.string().email() })
  .strict();

/** A sign-in's method: the provider, or `none` for e-mail and password and for Staff (ticket 49). */
export const ADMIN_SIGN_IN_METHOD_VALUES = [
  ...identityLinkedProviderSchema.options,
  "none",
] as const;
export const ADMIN_SIGN_IN_SORTS = ["when", "who"] as const;

/** Sign-ins: Auth events with search, sort and the event and method filters (ticket 49). */
export const adminSignInQuerySchema = adminPageQuerySchema.extend({
  q: z.string().trim().optional(),
  sort: z.enum(ADMIN_SIGN_IN_SORTS).default("when"),
  direction: z.enum(SORT_DIRECTIONS).default("desc"),
  /** Filters: values within one are OR, filters are AND. */
  event: z.array(z.enum(AUTH_EVENT_KINDS)).default([]),
  method: z.array(z.enum(ADMIN_SIGN_IN_METHOD_VALUES)).default([]),
});

export type AdminSignInQuery = z.infer<typeof adminSignInQuerySchema>;

export const adminSignInRowSchema = z
  .object({
    id: z.string().uuid(),
    kind: authEventKindSchema,
    userId: z.string().uuid().nullable(),
    user: adminAuthUserSchema.nullable(),
    provider: identityLinkedProviderSchema.nullable(),
    /** The platform read from the user agent, or null when it says none. */
    device: z.string().min(1).nullable(),
    /** The address with its last part hidden; the full address never leaves the API. */
    address: z.string().min(1).nullable(),
    createdAt: z.string().datetime(),
  })
  .strict();

export type AdminSignInRow = z.infer<typeof adminSignInRowSchema>;

export const adminAuthEventsSchema = z
  .object({
    /** Rows matching the search and the filters. */
    total: count,
    /** Every Auth event, whatever the search and filters. */
    unfilteredTotal: count,
    /** Each filter's values with their count under the search and the other filter. */
    facets: z
      .object({
        event: z.array(z.object({ value: authEventKindSchema, count }).strict()),
        method: z.array(z.object({ value: z.enum(ADMIN_SIGN_IN_METHOD_VALUES), count }).strict()),
      })
      .strict(),
    rows: z.array(adminSignInRowSchema),
  })
  .strict();

export type AdminAuthEvents = z.infer<typeof adminAuthEventsSchema>;

/** A detection's severity for a filter: Sentinel's rating, or `none` when it gave none. */
export const ADMIN_DETECTION_SEVERITY_VALUES = [...AUTH_DETECTION_SEVERITIES, "none"] as const;
export const ADMIN_DETECTION_SORTS = ["detected", "severity"] as const;

/** Detections: Auth security detections with search, sort and the severity and state filters. */
export const adminDetectionQuerySchema = adminPageQuerySchema.extend({
  q: z.string().trim().optional(),
  sort: z.enum(ADMIN_DETECTION_SORTS).default("detected"),
  direction: z.enum(SORT_DIRECTIONS).default("desc"),
  severity: z.array(z.enum(ADMIN_DETECTION_SEVERITY_VALUES)).default([]),
  state: z.array(z.enum(AUTH_DETECTION_STATES)).default([]),
});

export type AdminDetectionQuery = z.infer<typeof adminDetectionQuerySchema>;

export const authSecurityDetectionSchema = z
  .object({
    id: z.string().uuid(),
    kind: z.string().min(1),
    userId: z.string().uuid().nullable(),
    user: adminAuthUserSchema.nullable(),
    summary: z.string().min(1),
    severity: z.enum(AUTH_DETECTION_SEVERITIES).nullable(),
    state: z.enum(AUTH_DETECTION_STATES),
    reviewedAt: z.string().datetime().nullable(),
    detectedAt: z.string().datetime(),
  })
  .strict();

export type AuthSecurityDetection = z.infer<typeof authSecurityDetectionSchema>;

export const authSecurityDetectionsSchema = z
  .object({
    total: count,
    unfilteredTotal: count,
    facets: z
      .object({
        severity: z.array(
          z.object({ value: z.enum(ADMIN_DETECTION_SEVERITY_VALUES), count }).strict(),
        ),
        state: z.array(z.object({ value: z.enum(AUTH_DETECTION_STATES), count }).strict()),
      })
      .strict(),
    rows: z.array(authSecurityDetectionSchema),
  })
  .strict();

export type AuthSecurityDetections = z.infer<typeof authSecurityDetectionsSchema>;

export const adminDetectionIdParamSchema = z.object({ detectionId: z.string().uuid() }).strict();

/** Staff marks a detection reviewed; the reason goes to the audit log. */
export const adminDetectionReviewRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();
