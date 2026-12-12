/**
 * Watches the T3 hub on a timer and keeps two cards in the channel:
 *
 *  - One "Problem" card ("Macen svarer ikke.") once the hub has been silent for ten minutes. It is
 *    posted once per outage, not once per poll, and is edited in place when the hub answers again.
 *  - One "Dit skridt" card five days before the T3 sign-in ends, and not before. It is posted once
 *    (the store remembers it, so a restart does not post it again). When the sign-in ends the card
 *    is edited in place, or, when a restart came between, a new card says it, once.
 *
 * "Silent" means the hub could not be reached or timed out. A hub that answers with an error is
 * there, so it does not count. Nothing here reads or writes an address or a token.
 */

import { renderCard } from "../cards/index.js";
import type { Clock } from "../clock.js";
import type { Logger } from "../log.js";
import type { SlackAdapter } from "../slack/adapter.js";
import type { Store } from "../store.js";
import type { T3Client } from "../t3-client/index.js";
import type { HubObserver } from "./live-status.js";
import { macAnswersAgainCard, tokenExpiryCard } from "./texts.js";

export const SILENT_FOR_MS = 10 * 60 * 1000;
export const WARN_BEFORE_END_MS = 5 * 24 * 60 * 60 * 1000;
export const POLL_EVERY_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What the watch needs of Slack: post a card, and edit one in place. */
export type CardChannel = Pick<SlackAdapter, "postCard" | "updateCard">;

export interface HubWatch extends HubObserver {
  /** Asks the hub once, then posts or edits whichever card is due. Never throws. */
  tick(): Promise<void>;
  /** Starts ticking on a timer, with the channel the cards go to. */
  start(channel: CardChannel): { stop(): void };
}

export function createHubWatch(options: {
  /** The hub is asked by listing one thread. */
  client: T3Client;
  clock: Clock;
  log: Logger;
  store: Pick<Store, "firstSeen" | "recordEvent">;
  /** When the T3 sign-in ends; unset means no expiry card. */
  tokenEndsAt: Date | undefined;
  pollEveryMs?: number;
}): HubWatch {
  const { client, clock, log, store, tokenEndsAt } = options;
  let channel: CardChannel | undefined;
  let silentSince: number | undefined;
  let problemTs: string | undefined;
  let expiryTs: string | undefined;
  let busy = false;

  const warnedKey = tokenEndsAt && `sam-t3-token-warned:${tokenEndsAt.toISOString()}`;
  const endedKey = tokenEndsAt && `sam-t3-token-ended:${tokenEndsAt.toISOString()}`;

  async function settleProblem(cards: CardChannel, now: number): Promise<void> {
    if (silentSince === undefined) {
      if (problemTs === undefined) return;
      await cards.updateCard(problemTs, macAnswersAgainCard());
      problemTs = undefined;
      log.info("t3 hub answers again");
      return;
    }
    if (problemTs === undefined && now - silentSince >= SILENT_FOR_MS) {
      problemTs = await cards.postCard(renderCard("problem", { problem: "mac-not-answering" }));
      log.info("t3 hub silent, problem card posted");
    }
  }

  async function settleExpiry(cards: CardChannel, now: number): Promise<void> {
    if (tokenEndsAt === undefined || warnedKey === undefined || endedKey === undefined) return;
    const end = tokenEndsAt.getTime();
    if (now < end - WARN_BEFORE_END_MS) return;
    if (now < end) {
      // The warning: once, and a restart does not repeat it.
      if (expiryTs !== undefined || store.firstSeen(warnedKey) !== undefined) return;
      const daysLeft = Math.ceil((end - now) / DAY_MS);
      expiryTs = await cards.postCard(tokenExpiryCard(daysLeft));
      store.recordEvent({ id: warnedKey, source: "slack" });
      log.info("t3 token expiry card posted", { daysLeft });
      return;
    }
    // The sign-in has ended: tell it once. The warning is edited in place when this process posted
    // it; after a restart its message is not known, so a new card says it.
    if (store.firstSeen(endedKey) !== undefined) return;
    if (expiryTs === undefined) await cards.postCard(tokenExpiryCard(0));
    else await cards.updateCard(expiryTs, tokenExpiryCard(0));
    store.recordEvent({ id: endedKey, source: "slack" });
    log.info("t3 token expiry card says the sign-in has ended");
  }

  const watch: HubWatch = {
    observe: (answered) => {
      if (answered) silentSince = undefined;
      else silentSince ??= clock.now().getTime();
    },

    tick: async () => {
      if (busy) return;
      busy = true;
      try {
        const answer = await client.listThreads({ limit: 1 });
        // Only silence counts: an answer with an error means the hub is there.
        watch.observe(
          answer.ok || (answer.failure !== "unreachable" && answer.failure !== "timeout"),
        );
        if (channel === undefined) return;
        const now = clock.now().getTime();
        // Each card is tried on its own, so a failing Slack call for one never hides the other.
        for (const settle of [settleProblem, settleExpiry]) {
          try {
            await settle(channel, now);
          } catch (error) {
            log.error("t3 watch card failed", error);
          }
        }
      } finally {
        busy = false;
      }
    },

    start: (cards) => {
      channel = cards;
      const timer = setInterval(() => void watch.tick(), options.pollEveryMs ?? POLL_EVERY_MS);
      timer.unref();
      void watch.tick();
      return { stop: () => clearInterval(timer) };
    },
  };
  return watch;
}
