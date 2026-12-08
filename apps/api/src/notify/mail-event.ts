import type { ConsentTextVersionId } from "@kit/domain";

/**
 * A typed thing that happened which should reach someone by mail. Callers pass the event and its
 * facts; they never build subject, copy or markup.
 */
export type MailEvent =
  | { kind: "code"; to: string; data: { code: string } }
  | { kind: "email-change-code"; to: string; data: { code: string } }
  | { kind: "email-changed"; to: string; data: { newEmail: string } }
  | { kind: "account-deleted"; to: string; data: Record<string, never> }
  | {
      kind: "jersey-taken-down";
      to: string;
      data: { club: string; meta: string; reason?: string };
    }
  | {
      kind: "bid-new";
      to: string;
      data: {
        club: string;
        meta: string;
        photoUrl?: string;
        amountDkk: number;
        bidderHandle: string;
        bidderCity?: string;
        conversationId: string;
        messageId: string;
      };
    }
  | {
      kind: "bid-accepted";
      to: string;
      data: {
        club: string;
        meta: string;
        photoUrl?: string;
        amountDkk: number;
        ownerHandle: string;
        conversationId: string;
      };
    }
  | {
      kind: "bid-declined";
      to: string;
      data: {
        club: string;
        meta: string;
        photoUrl?: string;
        amountDkk: number;
        ownerHandle: string;
      } & (
        | { reason: "declined"; userJerseyId: string }
        | { reason: "went-to-another" | "jersey-deleted" }
      );
    }
  | {
      kind: "message-new";
      to: string;
      data: {
        senderHandle: string;
        conversationId: string;
      } & ({ content: "text"; text: string } | { content: "image" | "jersey"; text?: undefined });
    }
  | {
      kind: "wish-match";
      to: string;
      data: {
        club: string;
        meta: string;
        photoUrl?: string;
        ownerHandle: string;
        ownerCity?: string;
        jerseyId: string;
        /** What the wish names, as the footer says it: "Danmark 1992". Absent without a side. */
        wish?: string;
      };
    }
  /** To each Staff account when a Collector files a report. No handle or e-mail address. */
  | {
      kind: "report-filed";
      to: string;
      data: { reportUrl: string; reason: string | null; filedAt: Date };
    }
  /** Asks an address that signed up on the waitlist to confirm. Never marketing, never tracked. */
  | {
      kind: "newsletter-confirm";
      to: string;
      data: { textVersion: ConsentTextVersionId; confirmUrl: string; privacyUrl: string };
    }
  /** @deprecated Password-era mail, kept only while the admin app signs in through the API. */
  | { kind: "verify"; to: string; data: { url: string } }
  /** @deprecated Password-era mail, kept only while the admin app signs in through the API. */
  | { kind: "reset"; to: string; data: { url: string } };

export type MailKind = MailEvent["kind"];

type DistributiveOmit<T, K extends string> = T extends unknown ? Omit<T, K> : never;

/** The mails about another Collector (05–09): gated by blocks and the recipient's e-mail switch. */
export type CollectorMailEvent = DistributiveOmit<
  Extract<
    MailEvent,
    { kind: "bid-new" | "bid-accepted" | "bid-declined" | "message-new" | "wish-match" }
  >,
  "to"
>;
