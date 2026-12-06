import { ENTITLEMENT_SOURCES, JERSEY_SIZES, KIT_TYPES, USER_JERSEY_PHOTO_ROLES } from "@kit/domain";
import { z } from "zod";
import { entitlementSchema } from "../billing/entitlement.js";
import { jerseyConditionSchema } from "../collection/condition.js";
import { jerseyVisibilitySchema } from "../collection/visibility.js";
import { identityRoleSchema } from "../identity/session.js";

/** `safe()`: an offset beyond a safe integer does not fit Postgres and would answer 500. */
export const adminPageQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).safe().default(0),
  })
  .strict();

export type AdminPageQuery = z.infer<typeof adminPageQuerySchema>;

const count = z.number().int().nonnegative();

/** The Collectors list's views, sorts and their directions (ticket 43). */
export const ADMIN_COLLECTOR_VIEWS = ["all", "plan", "suspended"] as const;
export const ADMIN_COLLECTOR_SORTS = ["joined", "jerseys", "email"] as const;
export const SORT_DIRECTIONS = ["asc", "desc"] as const;

/** A Collector's plan for a filter: the live Entitlement's source, or `none` (ticket 44). */
export const ADMIN_COLLECTOR_PLAN_VALUES = [...ENTITLEMENT_SOURCES, "none"] as const;
export const ADMIN_COLLECTOR_ROLE_VALUES = ["user", "admin"] as const;

export const adminCollectorQuerySchema = adminPageQuerySchema.extend({
  q: z.string().trim().optional(),
  view: z.enum(ADMIN_COLLECTOR_VIEWS).default("all"),
  sort: z.enum(ADMIN_COLLECTOR_SORTS).default("joined"),
  direction: z.enum(SORT_DIRECTIONS).default("desc"),
  /** Filters: values within one are OR, filters are AND (ticket 44). */
  plan: z.array(z.enum(ADMIN_COLLECTOR_PLAN_VALUES)).default([]),
  country: z.array(z.union([z.string().uuid(), z.literal("none")])).default([]),
  role: z.array(z.enum(ADMIN_COLLECTOR_ROLE_VALUES)).default([]),
});

export type AdminCollectorQuery = z.infer<typeof adminCollectorQuerySchema>;

export const adminCollectorRowSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    role: identityRoleSchema,
    jerseyCount: z.number().int().nonnegative(),
    createdAt: z.string().datetime(),
    monogram: z.string().min(1).max(3),
    handle: z.string(),
    /** The source of a live Entitlement, or null when the Collector is on no plan. */
    plan: z.enum(ENTITLEMENT_SOURCES).nullable(),
    suspended: z.boolean(),
  })
  .strict();

export type AdminCollectorRow = z.infer<typeof adminCollectorRowSchema>;

export const adminCollectorListSchema = z
  .object({
    /** Rows matching the search and the view. */
    total: z.number().int().nonnegative(),
    /** Every Collector, whatever the search and view. */
    totalAll: z.number().int().nonnegative(),
    /** Rows matching the search in each view. */
    views: z.object({ all: count, plan: count, suspended: count }).strict(),
    /** Each filter's values with their count under the search, the view and the other filters. */
    facets: z
      .object({
        plan: z.array(z.object({ value: z.enum(ADMIN_COLLECTOR_PLAN_VALUES), count }).strict()),
        country: z.array(
          z
            .object({
              value: z.union([z.string().uuid(), z.literal("none")]),
              label: z.string().nullable(),
              /** The country's ISO 3166 alpha-2 code, for its flag; null for no country. */
              code: z.string().nullable(),
              count,
            })
            .strict(),
        ),
        role: z.array(z.object({ value: z.enum(ADMIN_COLLECTOR_ROLE_VALUES), count }).strict()),
      })
      .strict(),
    rows: z.array(adminCollectorRowSchema),
  })
  .strict();

export type AdminCollectorList = z.infer<typeof adminCollectorListSchema>;

export const adminCollectorUserIdParamSchema = z
  .object({
    userId: z.string().uuid(),
  })
  .strict();

export type AdminCollectorUserIdParam = z.infer<typeof adminCollectorUserIdParamSchema>;

/** Who suspended a Collector, when and why (ADR-0074). */
export const adminSuspensionSchema = z
  .object({
    at: z.string().datetime(),
    by: z.object({ id: z.string().uuid(), email: z.string().email().nullable() }).strict(),
    reason: z.string().min(1),
  })
  .strict();

export type AdminSuspension = z.infer<typeof adminSuspensionSchema>;

/** Staff suspends a Collector or lifts it; the reason goes to the audit log. */
export const adminSuspendRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();

export const adminCollectorUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    role: identityRoleSchema,
    jerseyCount: z.number().int().nonnegative(),
    adminCount: z.number().int().nonnegative(),
    createdAt: z.string().datetime(),
    monogram: z.string().min(1).max(3),
    /** The record page names a Collector by handle over e-mail (ticket 46). */
    handle: z.string(),
    entitlement: entitlementSchema,
    suspended: adminSuspensionSchema.nullable(),
  })
  .strict();

export type AdminCollectorUser = z.infer<typeof adminCollectorUserSchema>;

/** Empty when the club or national team has no label: the row still shows. */
const adminSideLabelSchema = z.string();

export const adminCollectorJerseyRowSchema = z
  .object({
    id: z.string().uuid(),
    clubLabel: adminSideLabelSchema,
    seasonLabel: z.string().min(1),
    type: z.enum(KIT_TYPES),
    photoPath: z.string().optional(),
  })
  .strict();

export type AdminCollectorJerseyRow = z.infer<typeof adminCollectorJerseyRowSchema>;

export const adminCollectorJerseyListSchema = z
  .object({
    total: z.number().int().nonnegative(),
    rows: z.array(adminCollectorJerseyRowSchema),
  })
  .strict();

export type AdminCollectorJerseyList = z.infer<typeof adminCollectorJerseyListSchema>;

/** The Jerseys list's sorts, and its state filter: Hidden by Staff or not (ticket 46). */
export const ADMIN_USER_JERSEY_SORTS = ["added", "club", "owner"] as const;
export const ADMIN_USER_JERSEY_STATES = ["shown", "hidden"] as const;

export const adminUserJerseyQuerySchema = adminPageQuerySchema.extend({
  q: z.string().trim().optional(),
  /** One Collector's UserJerseys only; their count is then the list's whole. */
  owner: z.string().uuid().optional(),
  sort: z.enum(ADMIN_USER_JERSEY_SORTS).default("added"),
  direction: z.enum(SORT_DIRECTIONS).default("desc"),
  /** Filters: values within one are OR, filters are AND. */
  visibility: z.array(jerseyVisibilitySchema).default([]),
  state: z.array(z.enum(ADMIN_USER_JERSEY_STATES)).default([]),
});

export type AdminUserJerseyQuery = z.infer<typeof adminUserJerseyQuerySchema>;

export const adminCollectorJerseyIndexRowSchema = z
  .object({
    id: z.string().uuid(),
    userId: z.string().uuid(),
    userEmail: z.string().email(),
    userHandle: z.string(),
    /** Staff owners get the ink avatar (Admin 2.0 · 5, Identity, person). */
    userRole: identityRoleSchema,
    clubLabel: adminSideLabelSchema,
    seasonLabel: z.string().min(1),
    type: z.enum(KIT_TYPES),
    photoPath: z.string().optional(),
    visibility: jerseyVisibilitySchema,
    hiddenByStaff: z.boolean(),
    createdAt: z.string().datetime(),
  })
  .strict();

export type AdminCollectorJerseyIndexRow = z.infer<typeof adminCollectorJerseyIndexRowSchema>;

export const adminCollectorJerseyIndexSchema = z
  .object({
    /** Rows matching the search and the filters. */
    total: count,
    /** Every UserJersey (of the owner, when one is given), whatever the search and filters. */
    totalAll: count,
    /** Each filter's values with their count under the search and the other filter. */
    facets: z
      .object({
        visibility: z.array(z.object({ value: jerseyVisibilitySchema, count }).strict()),
        state: z.array(z.object({ value: z.enum(ADMIN_USER_JERSEY_STATES), count }).strict()),
      })
      .strict(),
    rows: z.array(adminCollectorJerseyIndexRowSchema),
  })
  .strict();

export type AdminCollectorJerseyIndex = z.infer<typeof adminCollectorJerseyIndexSchema>;

export const adminCollectorJerseyParamsSchema = z
  .object({
    userId: z.string().uuid(),
    jerseyId: z.string().uuid(),
  })
  .strict();

export type AdminCollectorJerseyParams = z.infer<typeof adminCollectorJerseyParamsSchema>;

/** Why Staff took the jersey down: printed in the owner's mail and kept in the audit record. */
export const adminTakeDownRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();

/** Staff deletes a Collector on request; the reason goes to the audit log. */
export const adminCollectorDeleteRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();

export const adminCollectorJerseyPhotoSchema = z
  .object({
    id: z.string().uuid(),
    role: z.enum(USER_JERSEY_PHOTO_ROLES),
    photoPath: z.string().min(1),
  })
  .strict();

export type AdminCollectorJerseyPhoto = z.infer<typeof adminCollectorJerseyPhotoSchema>;

export const adminCollectorJerseyDrillSchema = z
  .object({
    id: z.string().uuid(),
    clubLabel: adminSideLabelSchema,
    seasonLabel: z.string().min(1),
    type: z.enum(KIT_TYPES),
    size: z.enum(JERSEY_SIZES),
    condition: jerseyConditionSchema,
    photos: z.array(adminCollectorJerseyPhotoSchema),
    /** Hidden by Staff (ADR-0074): when and by whom, or null. `email` is null once that Staff is gone. */
    hiddenByStaff: z
      .object({
        at: z.string().datetime(),
        by: z.object({ id: z.string().uuid(), email: z.string().email().nullable() }).strict(),
      })
      .strict()
      .nullable(),
  })
  .strict();

/** Staff hides or restores a jersey; the reason goes to the audit log. */
export const adminJerseyHideRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();

export type AdminCollectorJerseyDrill = z.infer<typeof adminCollectorJerseyDrillSchema>;

export const adminCollectorPhotoParamsSchema = z
  .object({
    userId: z.string().uuid(),
    jerseyId: z.string().uuid(),
    photoId: z.string().uuid(),
  })
  .strict();

export type AdminCollectorPhotoParams = z.infer<typeof adminCollectorPhotoParamsSchema>;
