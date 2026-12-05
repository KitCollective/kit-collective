import { KIT_TYPES } from "@kit/domain";
import { z } from "zod";
import { adminPageQuerySchema, SORT_DIRECTIONS } from "./collectors.js";
import { reportStatusSchema } from "./reports.js";

/** The Conversations list's sorts (ticket 45). Without one, newest activity first. */
export const ADMIN_CONVERSATION_SORTS = ["activity", "messages"] as const;

/**
 * Staff finds a Conversation without reading it (ADR-0075): who is talking, about which UserJersey,
 * the Bids and the reports. Only the messages schemas, behind a report and a reason, carry text.
 */
export const adminConversationQuerySchema = adminPageQuerySchema.extend({
  /** Matches either Collector's handle. */
  q: z.string().trim().optional(),
  /** "true" lists only Conversations a report was filed from; "false" only the others. */
  reported: z.enum(["true", "false"]).optional(),
  sort: z.enum(ADMIN_CONVERSATION_SORTS).optional(),
  direction: z.enum(SORT_DIRECTIONS).default("asc"),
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
    /** The jersey's first photo, read with the bearer; null without one or once it is gone. */
    photoPath: z.string().nullable(),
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

const count = z.number().int().nonnegative();

export const adminConversationListSchema = z
  .object({
    /** Rows matching the search and the view. */
    total: count,
    /** Every Conversation, whatever the search and view (ticket 45). */
    totalAll: count,
    /** Rows matching the search in each view: all, reported, not reported. */
    views: z.object({ all: count, reported: count, unreported: count }).strict(),
    rows: z.array(adminConversationRowSchema),
  })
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

/** Opening a reported Conversation's messages needs a reason, kept in the audit record. */
export const adminConversationMessagesRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();

export type AdminConversationMessagesRequest = z.infer<
  typeof adminConversationMessagesRequestSchema
>;

/**
 * One message as Staff reads it once a report names the Conversation (ADR-0075). A photo is only
 * said to be there: its bytes are not served to Staff.
 */
export const adminConversationMessageSchema = z
  .object({
    id: z.string().uuid(),
    senderId: z.string().uuid(),
    kind: z.enum(["text", "image", "bid", "system"]),
    text: z.string().nullable(),
    hasPhoto: z.boolean(),
    bidAmountDkk: z.number().int().nonnegative().nullable(),
    bidStatus: bidStatusSchema.nullable(),
    createdAt: z.string().datetime(),
  })
  .strict();

export type AdminConversationMessage = z.infer<typeof adminConversationMessageSchema>;

export const adminConversationMessagesSchema = z
  .object({
    /** The report the read rests on: the newest one naming the Conversation. */
    reportId: z.string().uuid(),
    /** Oldest first, as the Collectors read them. */
    messages: z.array(adminConversationMessageSchema),
  })
  .strict();

export type AdminConversationMessages = z.infer<typeof adminConversationMessagesSchema>;
