/**
 * Pure bid rules for Søg and Send bud (docs/design-system.md → Foreign UserJersey detail, Send bid).
 * No React, no react-native.
 */

import type { CollectionSendBidRequest } from "@kit/api-contract";
import { copy } from "@/locales";

/** A bid this Collector has waiting on the jersey. */
export type MyPendingBid = { amountDkk: number; conversationId: string };

/** What the foreign UserJersey detail dock holds. */
export type PeerJerseyDockState =
  | { kind: "send" }
  | { kind: "message-only" }
  | { kind: "own-pending"; amountDkk: number; conversationId: string };

/**
 * Button dock of the foreign UserJersey detail. A pending bid of this Collector wins: the button is
 * replaced by the own bid row, even when the owner has since closed the jersey for bid (one pending
 * bid per Collector per jersey, no way to bid again while it waits). Otherwise a jersey that is
 * åben for bud docks Send bud. One that is not åben for bud docks Button secondary Skriv til
 * handle alone (docs/design-system.md l.1526), and Send bud is never offered on it.
 */
export function peerJerseyDockState(input: {
  biddingEnabled: boolean;
  myPendingBid: MyPendingBid | null;
}): PeerJerseyDockState {
  if (input.myPendingBid) {
    return {
      kind: "own-pending",
      amountDkk: input.myPendingBid.amountDkk,
      conversationId: input.myPendingBid.conversationId,
    };
  }
  return input.biddingEnabled ? { kind: "send" } : { kind: "message-only" };
}

/** Whole kroner only: digits, no decimals (a separator is dropped), no leading zero. */
export function normalizeBidAmountInput(text: string): string {
  return text.replace(/\D/g, "").replace(/^0+/, "");
}

/** The three chips under the amount (docs/design-system.md → Changes 2026-12-01, second set). */
export const BID_AMOUNT_STEPS = [-50, 50, 100] as const;

/**
 * The amount after a chip, or null when the chip is disabled. An empty amount counts as 0. A Bid
 * is at least 1 kr, and there is no highest amount short of what can be counted exactly.
 */
export function adjustedBidAmount(amountText: string, step: number): string | null {
  const next = (Number.parseInt(amountText, 10) || 0) + step;
  return next >= 1 && Number.isSafeInteger(next) ? String(next) : null;
}

/**
 * The send body. A blank note sends no `bidNote` key at all, so a bid without a note is the same
 * request as before notes existed.
 */
export function sendBidRequest(amountText: string, note: string): CollectionSendBidRequest {
  const bidNote = note.trim();
  return { amountDkk: Number.parseInt(amountText, 10), ...(bidNote ? { bidNote } : {}) };
}

/** Button label: carries the whole-kroner amount, or plain "Send bud" without one. */
export function sendBidButtonLabel(amountText: string): string {
  const amount = Number.parseInt(amountText, 10);
  return Number.isInteger(amount) && amount >= 1
    ? copy.search.bid.sendAmount(amount)
    : copy.search.bid.send;
}

/** The Send bud button: the amount on the label, disabled until the amount is above zero. */
export function sendBidButton(amountText: string): { label: string; disabled: boolean } {
  const amount = Number.parseInt(amountText, 10);
  return {
    label: sendBidButtonLabel(amountText),
    disabled: !(Number.isInteger(amount) && amount >= 1),
  };
}

/** Copy of the own bid row in the dock: Dit bud, the amount, Afventer svar. */
export function ownBidRowCopy(amountDkk: number): {
  title: string;
  amount: string;
  status: string;
  accessibilityLabel: string;
} {
  const title = copy.search.bid.yourBid;
  const amount = copy.search.bid.amount(amountDkk);
  const status = copy.search.bid.awaitingReply;
  return { title, amount, status, accessibilityLabel: `${title}, ${amount}, ${status}` };
}

/** The Toast shown once on the foreign detail after a bid was sent. */
export function bidSentToastMessage(handle: string): string {
  return copy.search.bid.sentTo(handle);
}
