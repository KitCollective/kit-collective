import type {
  CollectionConversation,
  CollectionConversationLatest,
  CollectionConversations,
  CollectionWaitingBid,
} from "@kit/api-contract";
import {
  bidsOnJersey,
  groupWaitingBids,
  thumbOf,
  type WaitingJersey,
} from "@/inbox/waiting-jerseys";
import { copy } from "@/locales";
import type { SendBidSummary } from "@/search/send-bid-summary";

/**
 * Pure Indbakke view-model (docs/design-system.md → Inbox and Thread row, Revision 2026-10-10, and
 * Trøjerummet 5 → Changes 2026-12-01, second set): the Indbakke response in, the two sections and
 * their row text out, and the screen of the bids on one jersey. No React Native import, so it is
 * tested without rendering.
 *
 * Wording the lock does not give (Inbox gives only "Dit bud på n kr · Afventer svar" and "Bud
 * accepteret · n kr", "and so on"), kept to the thread view-model's words and flagged for
 * /to-design: the declined Bud, and the Collector's own answer to a Bud ("Du accepterede
 * buddet", "Du afviste buddet", "Afventer dit svar").
 */

export type InboxRow = {
  /**
   * `jerseyBids` under Venter på dit svar (all waiting bids on one jersey), `bid` on the screen
   * of the bids on one jersey, `person` under Samtaler (Thread row variants).
   */
  variant: "jerseyBids" | "bid" | "person";
  key: string;
  /** The conversation a `bid` or `person` row opens; on a `jerseyBids` row, the highest bid's. */
  conversationId: string;
  /** The Bud a row opens the thread at; null on a `person` row. */
  messageId: string | null;
  /** The jersey a `jerseyBids` row opens the bids of; null for a deleted jersey and on other rows. */
  jerseyId: string | null;
  /** The Collector's Handle; on a `jerseyBids` row, the one who bid highest. */
  handle: string;
  /** The `label` line: the Handle, or the jersey on a `jerseyBids` row. */
  title: string;
  /** The `caption` line under it. */
  snippet: string;
  /** The amount a `jerseyBids` or `bid` row prints; null on a `person` row. */
  amountLabel: string | null;
  /** The time beside the title; null where the caption already is the time. */
  timeLabel: string | null;
  /** The 8px dot and the snippet weight 500. A bid row never carries it. */
  unread: boolean;
  /** `person` and `bid` leading slot: the initial, or the peer photo when there is one. */
  initial: string;
  avatarUrl: string | null;
  /** `jerseyBids` leading slot: the jersey thumb (48 x 60). */
  thumbUrl: string | null;
  accessibilityLabel: string;
};

export type InboxSection = {
  title: string;
  /** The count in `mono` beside the heading; null where the heading has none. */
  count: string | null;
  rows: InboxRow[];
};

export type InboxViewModel = {
  /** Null when the Collector has no incoming pending Bud. */
  waiting: InboxSection | null;
  conversations: InboxSection;
  /** Both lists are empty: the screen shows the empty state instead of the sections. */
  empty: boolean;
};

function latestSnippet(latest: CollectionConversationLatest): string {
  switch (latest.kind) {
    case "text":
      return latest.text === "" ? copy.inbox.row.newMessage : latest.text;
    case "image":
      return copy.inbox.row.image;
    case "bid": {
      const amount = copy.inbox.amount(latest.amountDkk);
      if (latest.role === "outgoing") {
        switch (latest.status) {
          case "pending":
            return copy.inbox.row.outgoingPending(amount);
          case "accepted":
            return copy.inbox.row.outgoingAccepted(amount);
          case "declined":
            return copy.inbox.row.outgoingDeclined(amount);
        }
      }
      switch (latest.status) {
        case "pending":
          return copy.inbox.row.incomingPending(amount);
        case "accepted":
          return copy.inbox.row.incomingAccepted(amount);
        case "declined":
          return copy.inbox.row.incomingDeclined(amount);
      }
    }
  }
}

function accessibilityLabel(parts: string[], unread: boolean): string {
  return [...parts, ...(unread ? [copy.inbox.row.unread] : [])].join(", ");
}

function jerseyBidsRow(group: WaitingJersey, formatTime: (iso: string) => string): InboxRow {
  const { highest } = group;
  const jerseyLine = copy.inbox.row.jerseyLine(
    group.jersey.clubLabel,
    group.jersey.seasonLabel,
    group.jersey.type,
  );
  const snippet = copy.inbox.row.jerseyBidsCaption(group.bids.length, highest.bidderHandle);
  const amountLabel = copy.inbox.amount(highest.amountDkk);

  return {
    variant: "jerseyBids",
    key: group.key,
    conversationId: highest.conversationId,
    messageId: highest.messageId,
    jerseyId: group.userJerseyId,
    handle: highest.bidderHandle,
    title: jerseyLine,
    snippet,
    amountLabel,
    timeLabel: formatTime(group.newestAt),
    // Venter på dit svar holds actions, not messages: unread belongs to the Conversation.
    unread: false,
    initial: "",
    avatarUrl: null,
    thumbUrl: group.thumbUrl,
    accessibilityLabel: copy.inbox.row.jerseyBidsName(
      jerseyLine,
      group.bids.length,
      amountLabel,
      highest.bidderHandle,
    ),
  };
}

function bidRow(bid: CollectionWaitingBid, formatTime: (iso: string) => string): InboxRow {
  const timeLabel = formatTime(bid.createdAt);
  const amountLabel = copy.inbox.amount(bid.amountDkk);

  return {
    variant: "bid",
    key: bid.messageId,
    conversationId: bid.conversationId,
    messageId: bid.messageId,
    jerseyId: null,
    handle: bid.bidderHandle,
    title: bid.bidderHandle,
    snippet: timeLabel,
    amountLabel,
    timeLabel: null,
    unread: false,
    initial: bid.bidderHandle.charAt(0).toUpperCase(),
    avatarUrl: null,
    thumbUrl: null,
    accessibilityLabel: copy.inbox.row.bidName(bid.bidderHandle, amountLabel, timeLabel),
  };
}

function personRow(
  conversation: CollectionConversation,
  formatTime: (iso: string) => string,
): InboxRow {
  const snippet = latestSnippet(conversation.latest);
  const timeLabel = formatTime(conversation.updatedAt);

  return {
    variant: "person",
    key: conversation.id,
    conversationId: conversation.id,
    messageId: null,
    jerseyId: null,
    handle: conversation.peerHandle,
    title: conversation.peerHandle,
    snippet,
    amountLabel: null,
    timeLabel,
    unread: conversation.unread,
    initial: conversation.peerInitial,
    avatarUrl: conversation.peerAvatarUrl,
    thumbUrl: null,
    accessibilityLabel: accessibilityLabel(
      [conversation.peerHandle, snippet, timeLabel],
      conversation.unread,
    ),
  };
}

export function buildInbox(
  response: Pick<CollectionConversations, "waiting" | "conversations">,
  formatTime: (iso: string) => string,
): InboxViewModel {
  const groups = groupWaitingBids(response.waiting);
  const waiting: InboxSection | null =
    groups.length === 0
      ? null
      : {
          title: copy.inbox.sections.waiting,
          count: String(groups.length),
          rows: groups.map((group) => jerseyBidsRow(group, formatTime)),
        };

  return {
    waiting,
    conversations: {
      title: copy.inbox.sections.conversations,
      count: null,
      rows: response.conversations.map((conversation) => personRow(conversation, formatTime)),
    },
    empty: groups.length === 0 && response.conversations.length === 0,
  };
}

export type JerseyBidsViewModel = {
  /** Club, season and type of the jersey, from the stored snapshot, as Send bud's summary. */
  summary: SendBidSummary;
  thumbUrl: string | null;
  heading: string;
  rows: InboxRow[];
};

/**
 * The screen of the bids on one jersey: its summary, the heading with the count, and one row per
 * waiting bid. Null when no bid waits on it any more (the last one was answered).
 */
export function buildJerseyBids(
  waiting: CollectionWaitingBid[],
  jerseyId: string,
  formatTime: (iso: string) => string,
): JerseyBidsViewModel | null {
  const bids = bidsOnJersey(waiting, jerseyId);
  const [first] = bids;
  if (!first) {
    return null;
  }

  return {
    summary: {
      title: first.jersey.clubLabel,
      season: first.jersey.seasonLabel,
      facts: first.jersey.type,
      byline: copy.inbox.jerseyBids.yours,
    },
    thumbUrl: thumbOf(bids),
    heading: copy.inbox.jerseyBids.heading(bids.length),
    rows: bids.map((bid) => bidRow(bid, formatTime)),
  };
}

export type InboxListSection = InboxSection & {
  key: "waiting" | "conversations";
  data: InboxRow[];
};

/** The sections as the screen lists them: what waits for the Collector comes first. */
export function inboxSections({ waiting, conversations }: InboxViewModel): InboxListSection[] {
  const sections: InboxListSection[] = [];
  if (waiting) {
    sections.push({ ...waiting, key: "waiting", data: waiting.rows });
  }
  if (conversations.rows.length > 0) {
    sections.push({ ...conversations, key: "conversations", data: conversations.rows });
  }
  return sections;
}
