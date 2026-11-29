import type { CollectionConversationDetail } from "@kit/api-contract";

/**
 * What happens to the thread when the Collector acts in it, kept apart from the screen so it
 * can be proven without one.
 */

type BidStatus = NonNullable<CollectionConversationDetail["messages"][number]["bidStatus"]>;

export type BidDecision = "accept" | "decline";

export const MESSAGE_SEND_FAILURE = "Beskeden kunne ikke sendes.";
export const BID_ANSWER_FAILURE = "Buddet kunne ikke opdateres.";

export function withBidStatus(
  detail: CollectionConversationDetail,
  messageId: string,
  status: BidStatus,
): CollectionConversationDetail {
  return {
    ...detail,
    messages: detail.messages.map((message) =>
      message.id === messageId ? { ...message, bidStatus: status } : message,
    ),
  };
}

/**
 * Shows the answer at once and takes it back if the server refuses.
 * Resolves to whether the answer stands.
 */
export async function answerBid(
  decision: BidDecision,
  { send, show }: { send: () => Promise<unknown>; show: (status: BidStatus) => void },
): Promise<boolean> {
  show(decision === "accept" ? "accepted" : "declined");
  try {
    await send();
    return true;
  } catch {
    show("pending");
    return false;
  }
}

export type SendResult = { sent: true; error: null } | { sent: false; error: string };

/** The draft is only cleared on `sent`, so a failed message stays in the field for another try. */
export async function sendMessage(send: () => Promise<unknown>): Promise<SendResult> {
  try {
    await send();
    return { sent: true, error: null };
  } catch {
    return { sent: false, error: MESSAGE_SEND_FAILURE };
  }
}
