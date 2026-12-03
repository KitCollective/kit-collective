import type {
  AdminConversationBid,
  AdminConversationJersey,
  AdminConversationRow,
} from "@kit/api-contract";

type Collector = AdminConversationRow["collectors"][number];

/** A Collector in a Conversation: their handle, or their e-mail before they pick one. */
export function conversationCollectorName(collector: Collector): string {
  return collector.handle ? `@${collector.handle}` : collector.email;
}

/** The two Collectors of a Conversation in one line. */
export function conversationPairName(collectors: readonly Collector[]): string {
  return collectors.map(conversationCollectorName).join(" and ");
}

/** A jersey a Conversation is about: club or national team, season and type. */
export function conversationJerseyLabel(jersey: AdminConversationJersey): string {
  return `${jersey.clubLabel || "—"} · ${jersey.seasonLabel} · ${jersey.type}`;
}

export function formatBidStatus(status: AdminConversationBid["status"]): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "accepted":
      return "Accepted";
    case "declined":
      return "Declined";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** A Bid in one line: amount and state. */
export function bidLabel(bid: AdminConversationBid): string {
  return `${bid.amountDkk} kr · ${formatBidStatus(bid.status)}`;
}

/** Who sent a Bid, by name, from the Conversation's two Collectors. */
export function bidSenderName(bid: AdminConversationBid, collectors: readonly Collector[]): string {
  const sender = collectors.find((collector) => collector.id === bid.senderId);
  return sender ? conversationCollectorName(sender) : "—";
}
