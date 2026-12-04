import type { Db } from "@kit/db";
import { conversation, conversationMessage } from "@kit/db";
import { and, eq, inArray, ne, or } from "drizzle-orm";

/** A Bud declined without its owner answering it: who sent it, in which Conversation, for how much. */
export type DeclinedBud = {
  conversationId: string;
  messageId: string;
  senderId: string;
  bidAmountDkk: number | null;
};

const declinedBud = {
  conversationId: conversationMessage.conversationId,
  messageId: conversationMessage.id,
  senderId: conversationMessage.senderId,
  bidAmountDkk: conversationMessage.bidAmountDkk,
};

/**
 * Declines every pending Bud on one UserJersey, before that UserJersey is deleted.
 * The Conversation and its messages stay; Buds already answered are untouched.
 * Call it inside the transaction that deletes the UserJersey and before the delete:
 * once the row is gone, `user_jersey_id` is null and nothing matches.
 * Returns the declined Buds so the caller can tell each bidder.
 */
export async function declinePendingBudsOnUserJersey(
  db: Pick<Db, "update">,
  userJerseyId: string,
): Promise<DeclinedBud[]> {
  return db
    .update(conversationMessage)
    .set({ bidStatus: "declined" })
    .where(
      and(
        eq(conversationMessage.userJerseyId, userJerseyId),
        eq(conversationMessage.kind, "bid"),
        eq(conversationMessage.bidStatus, "pending"),
      ),
    )
    .returning(declinedBud);
}

/**
 * Declines every other pending Bud on one UserJersey, after the Bud `acceptedMessageId` was
 * accepted. Returns the declined Buds so the caller can tell each of those Conversations.
 */
export async function declineOtherPendingBudsOnUserJersey(
  db: Pick<Db, "update">,
  userJerseyId: string,
  acceptedMessageId: string,
): Promise<DeclinedBud[]> {
  return db
    .update(conversationMessage)
    .set({ bidStatus: "declined" })
    .where(
      and(
        eq(conversationMessage.userJerseyId, userJerseyId),
        eq(conversationMessage.kind, "bid"),
        eq(conversationMessage.bidStatus, "pending"),
        ne(conversationMessage.id, acceptedMessageId),
      ),
    )
    .returning(declinedBud);
}

/**
 * Declines every pending Bud in a Conversation `collectorId` is part of: the Buds they sent and the
 * Buds sent to them. Used when Staff suspends a Collector; lifting the suspension reopens none.
 */
export async function declinePendingBudsOfCollector(
  db: Pick<Db, "update" | "select">,
  collectorId: string,
): Promise<DeclinedBud[]> {
  const theirConversations = db
    .select({ id: conversation.id })
    .from(conversation)
    .where(
      or(
        eq(conversation.lowerCollectorId, collectorId),
        eq(conversation.upperCollectorId, collectorId),
      ),
    );
  return db
    .update(conversationMessage)
    .set({ bidStatus: "declined" })
    .where(
      and(
        inArray(conversationMessage.conversationId, theirConversations),
        eq(conversationMessage.kind, "bid"),
        eq(conversationMessage.bidStatus, "pending"),
      ),
    )
    .returning(declinedBud);
}
