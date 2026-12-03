import { KIT_TYPES } from "@kit/domain";
import { z } from "zod";
import { adminPageQuerySchema } from "./collectors.js";
import { reportStatusSchema } from "./reports.js";

/**
 * Staff finds a Conversation without reading it (ADR-0075 proposed): who is talking, about which
 * UserJersey, the Bids and the reports. No schema here has room for message text.
 */
export const adminConversationQuerySchema = adminPageQuerySchema.extend({
  /** Matches either Collector's handle. */
  q: z.string().trim().optional(),
  /** "true" lists only Conversations a report was filed from; "false" only the others. */
  reported: z.enum(["true", "false"]).optional(),
});

export type AdminConversationQuery = z.infer<typeof adminConversationQuerySchema>;

export const adminConversationIdParamSchema = z.object({ id: z.string().uuid() }).strict();

const conversationCollectorSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    /** Null until the Collector picks a handle. */
    handle: z.string().nullable(),
  })
  .strict();

/** The UserJersey as it was when the message about it was sent. `id` is null once it is gone. */
const conversationJerseySchema = z
  .object({
    id: z.string().uuid().nullable(),
    ownerId: z.string().uuid().nullable(),
    clubLabel: z.string(),
    seasonLabel: z.string(),
    type: z.enum(KIT_TYPES),
  })
  .strict();

export type AdminConversationJersey = z.infer<typeof conversationJerseySchema>;

const bidStatusSchema = z.enum(["pending", "accepted", "declined"]);

export const adminConversationBidSchema = z
  .object({
    id: z.string().uuid(),
    senderId: z.string().uuid(),
    amountDkk: z.number().int().nonnegative(),
    status: bidStatusSchema,
    createdAt: z.string().datetime(),
    userJersey: conversationJerseySchema,
  })
  .strict();

export type AdminConversationBid = z.infer<typeof adminConversationBidSchema>;

export const adminConversationRowSchema = z
  .object({
    id: z.string().uuid(),
    collectors: z.tuple([conversationCollectorSchema, conversationCollectorSchema]),
    /** The UserJersey of the latest message that names one; null when none does. */
    userJersey: conversationJerseySchema.nullable(),
    latestBid: adminConversationBidSchema.nullable(),
    messageCount: z.number().int().nonnegative(),
    reported: z.boolean(),
    lastActivityAt: z.string().datetime(),
  })
  .strict();

export type AdminConversationRow = z.infer<typeof adminConversationRowSchema>;

export const adminConversationListSchema = z
  .object({ rows: z.array(adminConversationRowSchema), total: z.number().int().nonnegative() })
  .strict();

export type AdminConversationList = z.infer<typeof adminConversationListSchema>;

const conversationReportSchema = z
  .object({
    id: z.string().uuid(),
    createdAt: z.string().datetime(),
    status: reportStatusSchema,
    /** Null once the reporter deleted their account; the report stays. */
    reporterHandle: z.string().nullable(),
  })
  .strict();

/** One Conversation for Staff: everything but its messages, which stay closed. */
export const adminConversationDrillSchema = z
  .object({
    id: z.string().uuid(),
    collectors: z.tuple([conversationCollectorSchema, conversationCollectorSchema]),
    createdAt: z.string().datetime(),
    lastActivityAt: z.string().datetime(),
    messageCount: z.number().int().nonnegative(),
    /** Newest first. */
    bids: z.array(adminConversationBidSchema),
    /** Newest first. */
    reports: z.array(conversationReportSchema),
  })
  .strict();

export type AdminConversationDrill = z.infer<typeof adminConversationDrillSchema>;
