import type { CollectionConversationDetail } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { answerBid, sendMessage, withBidStatus } from "@/inbox/thread-actions";
import { bidCardState, dayLabel } from "@/inbox/thread-view-model";

const BID_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const bid = {
  id: BID_ID,
  kind: "bid" as const,
  role: "incoming" as const,
  bidAmountDkk: 550,
  bidStatus: "pending" as const,
  createdAt: "2026-11-29T10:00:00.000Z",
};

const detail: CollectionConversationDetail = {
  id: "22222222-2222-4222-8222-222222222222",
  peerHandle: "sofie.b",
  messages: [bid],
};

function statusOf(current: CollectionConversationDetail) {
  const message = current.messages[0];
  return message ? bidCardState(message, current.peerHandle) : null;
}

describe("answering a Bud", () => {
  it.each([
    ["accept", "Accepteret"],
    ["decline", "Afvist"],
  ] as const)("shows the result of %s before the server has answered", async (decision, label) => {
    let current = detail;
    let release: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });

    const answer = answerBid(decision, {
      send: () => pending,
      show: (status) => {
        current = withBidStatus(current, BID_ID, status);
      },
    });

    expect(statusOf(current)).toMatchObject({ actions: "none", status: { label } });
    release();
    await expect(answer).resolves.toBe(true);
  });

  it("puts the buttons back when the server refuses", async () => {
    let current = detail;

    const answered = await answerBid("accept", {
      send: () => Promise.reject(new Error("offline")),
      show: (status) => {
        current = withBidStatus(current, BID_ID, status);
      },
    });

    expect(answered).toBe(false);
    expect(statusOf(current)).toMatchObject({ actions: "answer", status: null });
  });

  it("leaves every other message alone", () => {
    const other = { ...bid, id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" };
    const next = withBidStatus({ ...detail, messages: [bid, other] }, BID_ID, "declined");

    expect(next.messages[1]).toBe(other);
  });

  it("gives the seller who declines a state: Afvist, no buttons, no new Bud", () => {
    const card = bidCardState({ ...bid, bidStatus: "declined" }, "sofie.b");

    expect(card).toMatchObject({
      align: "start",
      actions: "none",
      status: { kind: "declined", label: "Afvist" },
      sendNewBidHref: null,
    });
    expect(card.accessibility.card).toContain("Afvist");
  });
});

describe("sending a message", () => {
  it("reports a failure to show, so the draft stays and Send tries again", async () => {
    await expect(sendMessage(() => Promise.reject(new Error("offline")))).resolves.toEqual({
      sent: false,
      error: "Beskeden kunne ikke sendes.",
    });
    await expect(sendMessage(() => Promise.resolve())).resolves.toEqual({
      sent: true,
      error: null,
    });
  });
});

describe("dayLabel", () => {
  const now = new Date(2026, 10, 29, 12);

  it("says I dag and I går, then the date", () => {
    expect(dayLabel(new Date(2026, 10, 29, 8).toISOString(), now)).toBe("I dag");
    expect(dayLabel(new Date(2026, 10, 28, 23).toISOString(), now)).toBe("I går");
    expect(dayLabel(new Date(2026, 10, 27, 12).toISOString(), now)).toBe("27. november 2026");
  });
});
