import type { NotificationPrefs } from "@kit/api-contract";
import { composeSortingDonePush } from "../kinds/push-sorting-done.js";
import type { PushContent } from "./push.service.js";
import type { PushEvent, PushKind } from "./push-event.js";

type Rule<Event> = {
  /** The Collector's push switch for it; null follows only "push on". */
  topic: keyof NotificationPrefs["push"] | null;
  /** False until Nicklas has approved the words: such a push never leaves through a real sender. */
  copyApproved: boolean;
  /** Two events with the same key are the same news to one Collector. */
  dedupeKey(event: Event): string;
  compose(event: Event): PushContent;
};

type Rules = { [Kind in PushKind]: Rule<Extract<PushEvent, { kind: Kind }>> };

const conversation = ({
  conversationId,
  messageId,
}: {
  conversationId: string;
  messageId: string;
}) => ({ type: "conversation", conversationId, messageId }) as const;

/** One row per kind. A kind added to PushEvent without a row does not compile. */
export const PUSH_RULES: Rules = {
  "sorting-done": {
    topic: null,
    copyApproved: true,
    dedupeKey: ({ sessionId }) => `sorting:${sessionId}`,
    compose: ({ sessionId }) => composeSortingDonePush(sessionId),
  },
  "bid-new": {
    topic: "bids",
    copyApproved: false,
    dedupeKey: ({ messageId }) => `bid:${messageId}`,
    compose: (event) => ({
      title: "Nyt bud på din trøje",
      body: `${event.actorHandle} har budt på ${event.club}, ${event.meta}.`,
      data: conversation(event),
    }),
  },
  "bid-accepted": {
    topic: "bids",
    copyApproved: false,
    dedupeKey: ({ messageId }) => `bid-answer:${messageId}`,
    compose: (event) => ({
      title: "Dit bud er accepteret",
      body: `${event.actorHandle} har sagt ja til dit bud på ${event.club}, ${event.meta}.`,
      data: conversation(event),
    }),
  },
  "bid-declined": {
    topic: "bids",
    copyApproved: false,
    dedupeKey: ({ messageId }) => `bid-answer:${messageId}`,
    compose: (event) => ({
      title: "Dit bud er afvist",
      body:
        event.reason === "went-to-another"
          ? "Trøjen er gået til en anden samler."
          : `${event.club}, ${event.meta}`,
      // Only a jersey that is still there can be bid on again.
      data:
        event.reason === "declined"
          ? { type: "send-bid", jerseyId: event.jerseyId }
          : conversation(event),
    }),
  },
  "message-new": {
    topic: "messages",
    copyApproved: false,
    dedupeKey: ({ messageId }) => `message:${messageId}`,
    compose: (event) => ({
      // The message itself stays off the lock screen.
      title: `Ny besked fra ${event.actorHandle}`,
      body: "Tryk for at læse og svare.",
      data: conversation(event),
    }),
  },
  "wish-match": {
    topic: "wishMatches",
    copyApproved: false,
    // One per jersey, however many of the Collector's wishes it answers.
    dedupeKey: ({ jerseyId }) => `wish-match:${jerseyId}`,
    compose: ({ jerseyId }) => ({
      title: "Din ønskede trøje er dukket op",
      body: "Tryk for at se trøjen.",
      data: { type: "jersey", jerseyId },
    }),
  },
  "favorite-opened": {
    topic: "favoriteOpened",
    copyApproved: false,
    // Once per jersey, however often it closes and opens again.
    dedupeKey: ({ jerseyId }) => `favorite-opened:${jerseyId}`,
    compose: ({ jerseyId }) => ({
      title: "En favorit er åben for bud",
      body: "Tryk for at se trøjen.",
      data: { type: "jersey", jerseyId },
    }),
  },
};
