import type { CollectionWaitingBid } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { bidsOnJersey, groupWaitingBids } from "@/inbox/waiting-jerseys";

const J1 = "00000000-0000-4000-8000-0000000000e1";
const J2 = "00000000-0000-4000-8000-0000000000e2";

let counter = 0;
function bid(overrides: Partial<CollectionWaitingBid> = {}): CollectionWaitingBid {
  counter += 1;
  const id = `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
  return {
    messageId: id,
    conversationId: id,
    userJerseyId: J1,
    bidderHandle: `bidder${counter}`,
    amountDkk: 300,
    createdAt: "2026-10-01T10:00:00.000Z",
    jersey: { clubLabel: "Arsenal", seasonLabel: "11/12", type: "Hjemme" },
    thumbUrl: null,
    ...overrides,
  };
}

describe("groupWaitingBids", () => {
  it("makes one group of bids on the same jersey and separate groups for different jerseys", () => {
    const groups = groupWaitingBids([
      bid({ userJerseyId: J1 }),
      bid({ userJerseyId: J2 }),
      bid({ userJerseyId: J1 }),
    ]);

    expect(groups.map((group) => [group.userJerseyId, group.bids.length])).toEqual([
      [J1, 2],
      [J2, 1],
    ]);
  });

  it("names the highest bid and its bidder", () => {
    const [group] = groupWaitingBids([
      bid({ amountDkk: 200, bidderHandle: "low" }),
      bid({ amountDkk: 500, bidderHandle: "high" }),
    ]);

    expect(group?.highest).toMatchObject({ amountDkk: 500, bidderHandle: "high" });
  });

  it("names the earlier of two equal highest bids", () => {
    const [group] = groupWaitingBids([
      bid({ amountDkk: 500, bidderHandle: "later", createdAt: "2026-10-02T10:00:00.000Z" }),
      bid({ amountDkk: 500, bidderHandle: "earlier", createdAt: "2026-10-01T10:00:00.000Z" }),
    ]);

    expect(group?.highest.bidderHandle).toBe("earlier");
  });

  it("orders jerseys by their newest bid, newest first", () => {
    const groups = groupWaitingBids([
      bid({ userJerseyId: J1, createdAt: "2026-10-01T10:00:00.000Z" }),
      bid({ userJerseyId: J2, createdAt: "2026-10-03T10:00:00.000Z" }),
      bid({ userJerseyId: J1, createdAt: "2026-10-02T10:00:00.000Z" }),
    ]);

    expect(groups.map((group) => group.userJerseyId)).toEqual([J2, J1]);
    expect(groups[1]?.newestAt).toBe("2026-10-02T10:00:00.000Z");
  });

  it("takes the thumb from any bid that has one", () => {
    const [group] = groupWaitingBids([bid({ thumbUrl: null }), bid({ thumbUrl: "/v1/p/1" })]);

    expect(group?.thumbUrl).toBe("/v1/p/1");
  });

  it("keeps each bid on a deleted jersey as a group of its own, from its snapshot", () => {
    const groups = groupWaitingBids([bid({ userJerseyId: null }), bid({ userJerseyId: null })]);

    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ userJerseyId: null, thumbUrl: null });
    expect(groups[0]?.jersey.clubLabel).toBe("Arsenal");
    expect(groups[0]?.key).not.toBe(groups[1]?.key);
  });

  it("returns nothing when nothing waits", () => {
    expect(groupWaitingBids([])).toEqual([]);
  });
});

describe("bidsOnJersey", () => {
  it("lists the bids on one jersey, highest first, the earlier of equal amounts first", () => {
    const rows = bidsOnJersey(
      [
        bid({ userJerseyId: J1, amountDkk: 300, bidderHandle: "mid" }),
        bid({ userJerseyId: J2, amountDkk: 900, bidderHandle: "other" }),
        bid({
          userJerseyId: J1,
          amountDkk: 500,
          bidderHandle: "tie-late",
          createdAt: "2026-10-02T10:00:00.000Z",
        }),
        bid({
          userJerseyId: J1,
          amountDkk: 500,
          bidderHandle: "tie-early",
          createdAt: "2026-10-01T10:00:00.000Z",
        }),
      ],
      J1,
    );

    expect(rows.map((row) => row.bidderHandle)).toEqual(["tie-early", "tie-late", "mid"]);
  });

  it("is empty when no bid waits on the jersey", () => {
    expect(bidsOnJersey([bid({ userJerseyId: J2 })], J1)).toEqual([]);
  });
});
