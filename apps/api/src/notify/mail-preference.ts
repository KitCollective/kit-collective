import type { MailKind } from "./mail-event.js";

/** `always` mails are never switched off; the others follow one e-mail switch of the Collector. */
export type MailRule = "always" | "bids" | "messages" | "wishMatches";

/**
 * The twelve mails of the e-mail lock, and the legacy password-era kinds, each with its rule.
 * An event added to `MailEvent` must be classified here or this file does not compile.
 */
export const MAIL_PREFERENCE = {
  // 01–04, 12: account mails. 10 and 11 are about money, so they cannot be switched off either.
  code: "always",
  "email-change-code": "always",
  "email-changed": "always",
  "account-deleted": "always",
  "jersey-taken-down": "always",
  "trial-ending": "always",
  "plus-expired": "always",
  // 05–07
  "bid-new": "bids",
  "bid-accepted": "bids",
  "bid-declined": "bids",
  // 08
  "message-new": "messages",
  // 09
  "wish-match": "wishMatches",
  // To an address on the waitlist that asked to sign up: no Collector switch applies.
  "newsletter-confirm": "always",
  // To Staff, not to a Collector: no Collector switch applies.
  "report-filed": "always",
  // Password-era mail, kept only while the admin app signs in through the API.
  verify: "always",
  reset: "always",
} as const satisfies Record<MailKind, MailRule> & Record<string, MailRule>;

export type ClassifiedMailKind = keyof typeof MAIL_PREFERENCE;
