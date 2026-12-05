/**
 * A typed thing that happened which may reach a Collector by push. Callers pass who it happened
 * to, who did it and the facts; PushGate decides whether it is sent, and the rules decide the
 * words and the place it opens. The map is docs/push-notifications.md.
 */
type FromCollector = { recipientId: string; actorId: string };
type Jersey = { club: string; meta: string };
type Bid = FromCollector &
  Jersey & { conversationId: string; messageId: string; actorHandle: string };

export type PushEvent =
  | { kind: "sorting-done"; recipientId: string; sessionId: string }
  | { kind: "jerseys-ready"; recipientId: string; sessionId: string; count: number }
  | (Bid & { kind: "bid-new" })
  | (Bid & { kind: "bid-accepted" })
  | (Bid & {
      kind: "bid-declined";
      jerseyId: string;
      reason: "declined" | "went-to-another" | "jersey-deleted";
    })
  | (FromCollector & {
      kind: "message-new";
      conversationId: string;
      messageId: string;
      actorHandle: string;
    })
  | (FromCollector & { kind: "wish-match"; jerseyId: string })
  | (FromCollector & { kind: "favorite-opened"; jerseyId: string });

export type PushKind = PushEvent["kind"];
