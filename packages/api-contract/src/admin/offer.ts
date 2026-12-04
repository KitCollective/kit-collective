import { z } from "zod";
import { offerSchema } from "../billing/offer.js";

/** The Staff member who last changed one Offer field, and when (from the Staff audit log). */
export const adminOfferLastChangeSchema = z
  .object({
    at: z.string().datetime(),
    by: z.object({ id: z.string().uuid(), email: z.string().email().nullable() }).strict(),
  })
  .strict();

export type AdminOfferLastChange = z.infer<typeof adminOfferLastChangeSchema>;

/**
 * Whether the stores' notifications (App Store Server Notifications, Google Play real-time
 * developer notifications) reach the API. Milestone 8 connects them; until then the only value is
 * `not_connected`, so nothing can claim they are.
 */
export const ADMIN_STORE_NOTIFICATION_STATES = ["not_connected"] as const;

/** The Offer place in Admin (ticket 50): the Offer, who changed each field last, what it touches. */
export const adminOfferSchema = z
  .object({
    offer: offerSchema,
    lastChanges: z
      .object({
        monthProductId: adminOfferLastChangeSchema.nullable(),
        yearProductId: adminOfferLastChangeSchema.nullable(),
        trialEnabled: adminOfferLastChangeSchema.nullable(),
        trialDays: adminOfferLastChangeSchema.nullable(),
      })
      .strict(),
    /** Collectors with a live Entitlement from a store product or the Nest-trial; Comp is not. */
    collectorsOnOffer: z.number().int().nonnegative(),
    storeNotifications: z.enum(ADMIN_STORE_NOTIFICATION_STATES),
  })
  .strict();

export type AdminOffer = z.infer<typeof adminOfferSchema>;

/** Staff changes the Offer: every field as it should be after, and why (to the audit log). */
export const adminOfferChangeRequestSchema = offerSchema
  .extend({ reason: z.string().trim().min(1).max(500) })
  .strict();

export type AdminOfferChangeRequest = z.infer<typeof adminOfferChangeRequestSchema>;
