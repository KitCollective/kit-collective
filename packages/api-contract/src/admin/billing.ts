import { z } from "zod";
import { entitlementSchema } from "../billing/entitlement.js";

export const grantCompRequestSchema = z
  .object({
    expires: z.string().datetime(),
  })
  .strict();

export type GrantCompRequest = z.infer<typeof grantCompRequestSchema>;

export const grantCompResponseSchema = entitlementSchema;

export type GrantCompResponse = z.infer<typeof grantCompResponseSchema>;

export const GRANT_COMP_ERROR_CODES = ["STORE_ENTITLEMENT_LIVE"] as const;

export type GrantCompErrorCode = (typeof GRANT_COMP_ERROR_CODES)[number];

export const grantCompErrorSchema = z
  .object({
    code: z.enum(GRANT_COMP_ERROR_CODES),
    message: z.string().min(1),
  })
  .strict();

export type GrantCompError = z.infer<typeof grantCompErrorSchema>;
