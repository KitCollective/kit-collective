import type {
  CollectionConversation,
  CollectionConversationLatest,
  CollectionConversations,
  CollectionWaitingBid,
} from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { buildInbox, buildJerseyBids } from "@/inbox/inbox-view-model";

const ID_A = "00000000-0000-4000-8000-0000000000a1";
const ID_B = "00000000-0000-4000-8000-0000000000b1";
const ID_C = "00000000-0000-4000-8000-0000000000c1";
const JERSEY = "00000000-0000-4000-8000-0000000000e1";
const OTHER_JERSEY = "00000000-0000-4000-8000-0000000000e2";

/** The time label is a seam: the view-model takes it, so the test pins what it was given. */
const formatTime = (iso: string) => `t:${iso.slice(11, 16)}`;

function waiting(overrides: Partial<CollectionWaitingBid> = {}): CollectionWaitingBid {
  return {
    messageId: ID_A,
    conversationId: ID_B,
    userJerseyId: JERSEY,
    bidderHandle: "e2e_peer",
    amountDkk: 300,
    createdAt: "2026-10-01T10:30:00.000Z",
    jersey: { clubLabel: "Brøndby IF", seasonLabel: "2023/24", type: "Hjemme" },
    thumbUrl: "/v1/collection/photos/p1",
    ...overrides,
  };
}

function conversation(
  latest: CollectionConversationLatest,
  overrides: Partial<CollectionConversation> = {},
): CollectionConversation {
  return {
    id: ID_B,
    peerHandle: "mikkel_fck",
    peerInitial: "M",
    peerAvatarUrl: null,
    latest,
    updatedAt: "2026-10-01T09:15:00.000Z",
    unread: false,
    ...overrides,
  };
}

function response(overrides: Partial<CollectionConversations> = {}): CollectionConversations {
  return { waiting: [], conversations: [], unreadCount: 0, ...overrides };
}

describe("buildInbox", () => {
  it("reads a Conversation without readable text as Ny besked", () => {
    const inbox = buildInbox(
      response({ conversations: [conversation({ kind: "text", text: "" })] }),
      formatTime,
    );

    expect(inbox.conversations.rows[0]?.snippet).toBe("Ny besked");
  });

  describe("Venter på dit svar", () => {
    it("has no section when nothing waits", () => {
      const inbox = buildInbox(
        response({ conversations: [conversation({ kind: "text", text: "Hej" })] }),
        formatTime,
      );

      expect(inbox.waiting).toBeNull();
    });

    it("is a section with one row per jersey, and the count of rows beside the heading", () => {
      const inbox = buildInbox(
        response({
          waiting: [
            waiting({ messageId: ID_A }),
            waiting({ messageId: ID_B, userJerseyId: JERSEY }),
            waiting({ messageId: ID_C, userJerseyId: OTHER_JERSEY }),
          ],
        }),
        formatTime,
      );

      expect(inbox.waiting?.title).toBe("Venter på dit svar");
      expect(inbox.waiting?.count).toBe("2");
      expect(inbox.waiting?.rows).toHaveLength(2);
    });

    it("shows the grouped row with the jersey, the caption, the highest amount and the thumb", () => {
      const inbox = buildInbox(response({ waiting: [waiting()] }), formatTime);
      const row = inbox.waiting?.rows[0];

      expect(row).toMatchObject({
        variant: "jerseyBids",
        jerseyId: JERSEY,
        conversationId: ID_B,
        messageId: ID_A,
        title: "Brøndby IF 2023/24, hjemme",
        snippet: "1 bud fra e2e_peer",
        amountLabel: "300 kr",
        timeLabel: "t:10:30",
        thumbUrl: "/v1/collection/photos/p1",
      });
    });

    it("reads n bud, højest fra the highest bidder when more than one bid waits", () => {
      const inbox = buildInbox(
        response({
          waiting: [
            waiting({ messageId: ID_A, amountDkk: 200, bidderHandle: "low" }),
            waiting({ messageId: ID_C, amountDkk: 450, bidderHandle: "high" }),
          ],
        }),
        formatTime,
      );
      const row = inbox.waiting?.rows[0];

      expect(row?.snippet).toBe("2 bud, højest fra high");
      expect(row?.amountLabel).toBe("450 kr");
      expect(row?.accessibilityLabel).toBe(
        "Brøndby IF 2023/24, hjemme, 2 bud, højest 450 kr fra high",
      );
    });

    it("names a single bid with its amount and bidder", () => {
      const inbox = buildInbox(response({ waiting: [waiting()] }), formatTime);

      expect(inbox.waiting?.rows[0]?.accessibilityLabel).toBe(
        "Brøndby IF 2023/24, hjemme, 1 bud på 300 kr fra e2e_peer",
      );
    });

    it("recomputes the count and the highest amount when a bid is answered", () => {
      const low = waiting({ messageId: ID_A, amountDkk: 200, bidderHandle: "low" });
      const afterDecline = buildInbox(response({ waiting: [low] }), formatTime);
      const afterAll = buildInbox(response({ waiting: [] }), formatTime);

      expect(afterDecline.waiting?.rows[0]).toMatchObject({
        snippet: "1 bud fra low",
        amountLabel: "200 kr",
      });
      expect(afterAll.waiting).toBeNull();
    });

    it("keeps a bid on a deleted jersey as a row of its own, from its snapshot, with no thumb", () => {
      const inbox = buildInbox(
        response({ waiting: [waiting({ userJerseyId: null, thumbUrl: null })] }),
        formatTime,
      );

      expect(inbox.waiting?.rows[0]).toMatchObject({
        jerseyId: null,
        title: "Brøndby IF 2023/24, hjemme",
        thumbUrl: null,
        messageId: ID_A,
      });
    });

    it("keeps the thumb empty when the jersey has none", () => {
      const inbox = buildInbox(response({ waiting: [waiting({ thumbUrl: null })] }), formatTime);

      expect(inbox.waiting?.rows[0]?.thumbUrl).toBeNull();
    });

    it("carries no unread dot, even when the Conversation of the Bud is unread", () => {
      const inbox = buildInbox(
        response({
          waiting: [waiting()],
          conversations: [conversation({ kind: "text", text: "Hej" }, { id: ID_B, unread: true })],
        }),
        formatTime,
      );

      expect(inbox.waiting?.rows[0]?.unread).toBe(false);
    });
  });

  describe("Bud på én trøje", () => {
    it("has the summary, the heading with the count and one bid row per bid, highest first", () => {
      const screen = buildJerseyBids(
        [
          waiting({ messageId: ID_A, amountDkk: 200, bidderHandle: "sofie.b" }),
          waiting({ messageId: ID_C, amountDkk: 450, bidderHandle: "jonas1988" }),
          waiting({ messageId: ID_B, userJerseyId: OTHER_JERSEY, amountDkk: 999 }),
        ],
        JERSEY,
        formatTime,
      );

      expect(screen?.summary).toEqual({
        title: "Brøndby IF",
        season: "2023/24",
        facts: "Hjemme",
        byline: "Din trøje",
      });
      expect(screen?.heading).toBe("2 bud venter på dit svar");
      expect(screen?.rows.map((row) => row.handle)).toEqual(["jonas1988", "sofie.b"]);
    });

    it("reads a bid row as a letter, the Handle, the time and the amount, with no city or photo", () => {
      const row = buildJerseyBids([waiting({ bidderHandle: "sofie.b" })], JERSEY, formatTime)
        ?.rows[0];

      expect(row).toMatchObject({
        variant: "bid",
        conversationId: ID_B,
        messageId: ID_A,
        title: "sofie.b",
        initial: "S",
        snippet: "t:10:30",
        timeLabel: null,
        amountLabel: "300 kr",
        avatarUrl: null,
        accessibilityLabel: "Bud fra sofie.b, 300 kr, t:10:30",
      });
    });

    it("reads one bid in the singular", () => {
      expect(buildJerseyBids([waiting()], JERSEY, formatTime)?.heading).toBe(
        "1 bud venter på dit svar",
      );
    });

    it("is null once the last bid on the jersey is answered", () => {
      expect(
        buildJerseyBids([waiting({ userJerseyId: OTHER_JERSEY })], JERSEY, formatTime),
      ).toBeNull();
    });
  });

  describe("Samtaler", () => {
    it("lists one person row per Collector in the order given", () => {
      const inbox = buildInbox(
        response({
          conversations: [
            conversation({ kind: "text", text: "Nyeste" }, { id: ID_A, peerHandle: "anna" }),
            conversation({ kind: "text", text: "Ældre" }, { id: ID_B, peerHandle: "bo" }),
          ],
        }),
        formatTime,
      );

      expect(inbox.conversations.title).toBe("Samtaler");
      expect(inbox.conversations.rows.map((row) => row.handle)).toEqual(["anna", "bo"]);
      expect(inbox.conversations.rows[0]).toMatchObject({
        variant: "person",
        key: ID_A,
        conversationId: ID_A,
        initial: "M",
        avatarUrl: null,
        timeLabel: "t:09:15",
      });
    });

    it("passes the peer photo on for the 48px Avatar", () => {
      const inbox = buildInbox(
        response({
          conversations: [
            conversation(
              { kind: "text", text: "Hej" },
              { peerAvatarUrl: "/v1/identity/peers/abc/avatar" },
            ),
          ],
        }),
        formatTime,
      );

      expect(inbox.conversations.rows[0]?.avatarUrl).toBe("/v1/identity/peers/abc/avatar");
    });

    it.each<[string, CollectionConversationLatest, string]>([
      ["a text", { kind: "text", text: "Er den stadig til salg?" }, "Er den stadig til salg?"],
      ["an image", { kind: "image" }, "Billede"],
      [
        "my pending Bud",
        { kind: "bid", amountDkk: 400, status: "pending", role: "outgoing" },
        "Dit bud på 400 kr · Afventer svar",
      ],
      [
        "my accepted Bud",
        { kind: "bid", amountDkk: 400, status: "accepted", role: "outgoing" },
        "Bud accepteret · 400 kr",
      ],
      [
        "my declined Bud",
        { kind: "bid", amountDkk: 400, status: "declined", role: "outgoing" },
        "Bud afvist · 400 kr",
      ],
      [
        "their pending Bud",
        { kind: "bid", amountDkk: 250, status: "pending", role: "incoming" },
        "Bud på 250 kr · Afventer dit svar",
      ],
      [
        "their Bud I accepted",
        { kind: "bid", amountDkk: 250, status: "accepted", role: "incoming" },
        "Du accepterede buddet · 250 kr",
      ],
      [
        "their Bud I declined",
        { kind: "bid", amountDkk: 250, status: "declined", role: "incoming" },
        "Du afviste buddet · 250 kr",
      ],
    ])("reads %s as the snippet", (_name, latest, snippet) => {
      const inbox = buildInbox(response({ conversations: [conversation(latest)] }), formatTime);

      expect(inbox.conversations.rows[0]?.snippet).toBe(snippet);
    });

    it("marks an unread row, with no row fill in the model", () => {
      const inbox = buildInbox(
        response({
          conversations: [conversation({ kind: "text", text: "Hej" }, { unread: true })],
        }),
        formatTime,
      );

      expect(inbox.conversations.rows[0]?.unread).toBe(true);
      expect(Object.keys(inbox.conversations.rows[0] ?? {})).not.toContain("fill");
    });

    it("leaves a read row unmarked", () => {
      const inbox = buildInbox(
        response({ conversations: [conversation({ kind: "text", text: "Hej" })] }),
        formatTime,
      );

      expect(inbox.conversations.rows[0]?.unread).toBe(false);
    });

    it("names a read row with handle, snippet and time", () => {
      const inbox = buildInbox(
        response({ conversations: [conversation({ kind: "text", text: "Hej" })] }),
        formatTime,
      );

      expect(inbox.conversations.rows[0]?.accessibilityLabel).toBe("mikkel_fck, Hej, t:09:15");
    });

    it("adds ulæst to the name of an unread row", () => {
      const inbox = buildInbox(
        response({
          conversations: [conversation({ kind: "text", text: "Hej" }, { unread: true })],
        }),
        formatTime,
      );

      expect(inbox.conversations.rows[0]?.accessibilityLabel).toBe(
        "mikkel_fck, Hej, t:09:15, ulæst",
      );
    });
  });

  describe("empty", () => {
    it("is true when both lists are empty", () => {
      expect(buildInbox(response(), formatTime).empty).toBe(true);
    });

    it("is false when only Buds wait", () => {
      expect(buildInbox(response({ waiting: [waiting()] }), formatTime).empty).toBe(false);
    });

    it("is false when only Conversations exist", () => {
      const inbox = buildInbox(
        response({ conversations: [conversation({ kind: "image" })] }),
        formatTime,
      );

      expect(inbox.empty).toBe(false);
    });
  });
});
