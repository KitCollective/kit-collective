import { KIT_TYPES } from "@kit/domain";
import { z } from "zod";
import { reportStatusSchema } from "./reports.js";

/** The shortest term Find sends to the API; Places match from the first character (ticket 51). */
export const ADMIN_FIND_MIN_LENGTH = 2;

/** The most results in one group of Find (docs/design-system.md, Admin 2.0 · 5, Find). */
export const ADMIN_FIND_GROUP_SIZE = 5;

/** `GET /v1/admin/find?q=`: the term, trimmed, at least two characters. */
export const adminFindQuerySchema = z
  .object({ q: z.string().trim().min(ADMIN_FIND_MIN_LENGTH).max(100) })
  .strict();

export type AdminFindQuery = z.infer<typeof adminFindQuerySchema>;

const id = z.string().uuid();

/** A Collector, as the person identity cell shows them. */
export const adminFindCollectorSchema = z
  .object({
    id,
    handle: z.string(),
    email: z.string(),
    role: z.enum(["user", "admin"]),
  })
  .strict();

/** A UserJersey, as the jersey identity cell shows it; it opens on its owner's page. */
export const adminFindJerseySchema = z
  .object({
    id,
    userId: id,
    sideLabel: z.string(),
    seasonLabel: z.string(),
    type: z.enum(KIT_TYPES),
    photoPath: z.string().optional(),
  })
  .strict();

/** `handle` is null once that Collector deleted their account; the report stays. */
const findPartySchema = z.object({ id, handle: z.string().nullable() }).strict();

/** A report: who it is about, why, and the photo of the jersey it was filed from. */
export const adminFindReportSchema = z
  .object({
    id,
    status: reportStatusSchema,
    reason: z.string().nullable(),
    reported: findPartySchema,
    photoPath: z.string().optional(),
  })
  .strict();

/** A Club or a national team, as the team identity cell shows it. */
export const adminFindTeamSchema = z
  .object({
    id,
    entityType: z.enum(["club", "national_team"]),
    label: z.string().min(1),
    monogram: z.string().min(1).max(3),
    markPath: z.string().optional(),
    countryLabel: z.string().optional(),
    /** The country's ISO 3166 code, for its flag (Admin 2.0 · 5, Flag). */
    countryCode: z.string().optional(),
  })
  .strict();

/** A catalog Kit, as the jersey identity cell shows it, with its own photo. */
export const adminFindKitSchema = z
  .object({
    id,
    sideLabel: z.string(),
    seasonLabel: z.string(),
    type: z.enum(KIT_TYPES),
    variant: z.string().optional(),
    photoPath: z.string().optional(),
  })
  .strict();

/** A Player: photo or monogram, name over country. */
export const adminFindPlayerSchema = z
  .object({
    id,
    label: z.string().min(1),
    monogram: z.string().min(1).max(3),
    photoPath: z.string().optional(),
    countryLabel: z.string().optional(),
    countryCode: z.string().optional(),
  })
  .strict();

const group = <Schema extends z.ZodTypeAny>(schema: Schema) =>
  z.array(schema).max(ADMIN_FIND_GROUP_SIZE);

/** Every record group of Find in one answer, in the lock's order; Places match on the client. */
export const adminFindResultSchema = z
  .object({
    collectors: group(adminFindCollectorSchema),
    jerseys: group(adminFindJerseySchema),
    reports: group(adminFindReportSchema),
    teams: group(adminFindTeamSchema),
    kits: group(adminFindKitSchema),
    players: group(adminFindPlayerSchema),
  })
  .strict();

export type AdminFindCollector = z.infer<typeof adminFindCollectorSchema>;
export type AdminFindJersey = z.infer<typeof adminFindJerseySchema>;
export type AdminFindReport = z.infer<typeof adminFindReportSchema>;
export type AdminFindTeam = z.infer<typeof adminFindTeamSchema>;
export type AdminFindKit = z.infer<typeof adminFindKitSchema>;
export type AdminFindPlayer = z.infer<typeof adminFindPlayerSchema>;
export type AdminFindResult = z.infer<typeof adminFindResultSchema>;
