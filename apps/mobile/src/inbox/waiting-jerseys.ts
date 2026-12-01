import type { CollectionWaitingBid } from "@kit/api-contract";

/** The incoming pending bids on one jersey, as one row of Venter på dit svar. */
export type WaitingJersey = {
  /** `jersey:<id>`, or `bid:<messageId>` for a deleted jersey, whose bids cannot be grouped by id. */
  key: string;
  /** Null once the jersey is deleted: the row then opens the bid's conversation instead. */
  userJerseyId: string | null;
  /** Club, season and type: the jersey's stored snapshot. */
  jersey: CollectionWaitingBid["jersey"];
  thumbUrl: string | null;
  /** Highest amount first, the earlier of two equal amounts first. */
  bids: CollectionWaitingBid[];
  highest: CollectionWaitingBid;
  /** When the newest of the bids was made; orders the jerseys. */
  newestAt: string;
};

/** The highest amount first; of two equal amounts the earlier bid first. */
function byAmountThenAge(a: CollectionWaitingBid, b: CollectionWaitingBid): number {
  return b.amountDkk - a.amountDkk || a.createdAt.localeCompare(b.createdAt);
}

/** The jersey's thumb: any of its bids may carry it. */
export function thumbOf(bids: CollectionWaitingBid[]): string | null {
  return bids.find((bid) => bid.thumbUrl)?.thumbUrl ?? null;
}

/** The waiting bids on one jersey, in the order the bids screen lists them. */
export function bidsOnJersey(
  waiting: CollectionWaitingBid[],
  userJerseyId: string,
): CollectionWaitingBid[] {
  return waiting.filter((bid) => bid.userJerseyId === userJerseyId).sort(byAmountThenAge);
}

/**
 * One group per jersey, newest bid first. The Indbakke response lists every pending bid, so the
 * count and the highest amount come from here; if that list is ever capped they must come from
 * the API instead.
 */
export function groupWaitingBids(waiting: CollectionWaitingBid[]): WaitingJersey[] {
  const byKey = new Map<string, CollectionWaitingBid[]>();
  for (const bid of waiting) {
    const key = bid.userJerseyId ? `jersey:${bid.userJerseyId}` : `bid:${bid.messageId}`;
    const group = byKey.get(key);
    if (group) {
      group.push(bid);
    } else {
      byKey.set(key, [bid]);
    }
  }

  const groups: WaitingJersey[] = [];
  for (const [key, group] of byKey) {
    const bids = group.sort(byAmountThenAge);
    const [highest] = bids;
    if (!highest) {
      continue;
    }
    groups.push({
      key,
      userJerseyId: highest.userJerseyId,
      jersey: highest.jersey,
      thumbUrl: thumbOf(bids),
      bids,
      highest,
      newestAt: bids.reduce((newest, bid) => (bid.createdAt > newest ? bid.createdAt : newest), ""),
    });
  }

  return groups.sort((a, b) => b.newestAt.localeCompare(a.newestAt));
}
