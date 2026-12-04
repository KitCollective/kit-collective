import { type Db, pushNotice } from "@kit/db";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { DB } from "../../db/db.module.js";
import { isSuspended } from "../../moderation/blocked-peers.js";
import { ModerationService } from "../../moderation/moderation.service.js";
import { loadNotificationPrefs } from "../notification-prefs.js";
import { PushService } from "./push.service.js";
import type { PushEvent } from "./push-event.js";
import { PUSH_RULES } from "./push-rules.js";

/**
 * The one way a push is decided. Nothing is sent for a Collector's own action, between two
 * Collectors where either blocked the other, to a Suspended Collector, with push or the topic switched off, without a
 * device, or when this Collector has had this news before. It never throws, so the action that
 * caused the event succeeds whatever happens here.
 */
@Injectable()
export class PushGate {
  private readonly logger = new Logger(PushGate.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly pushService: PushService,
    private readonly moderation: ModerationService,
  ) {}

  async send(event: PushEvent): Promise<void> {
    try {
      // SAFETY: the row is looked up by this event's own kind, so it takes exactly this event.
      const rule = PUSH_RULES[event.kind] as (typeof PUSH_RULES)["sorting-done"];
      // SAFETY: as above.
      const subject = event as Parameters<typeof rule.compose>[0];
      const { recipientId } = event;
      if ("actorId" in event) {
        if (event.actorId === recipientId) {
          return;
        }
        if (await this.moderation.isBlocked(recipientId, event.actorId)) {
          return;
        }
      }
      if (await isSuspended(this.db, { id: recipientId })) {
        return;
      }
      if (rule.topic && !(await loadNotificationPrefs(this.db, recipientId)).push[rule.topic]) {
        return;
      }
      if (!rule.copyApproved && this.pushService.reachesPhones) {
        return;
      }
      const tokens = await this.pushService.reachableTokens(recipientId);
      if (tokens.length === 0) {
        return;
      }
      // The insert is the claim: the same news a second time finds it taken.
      const claimed = await this.db
        .insert(pushNotice)
        .values({ userId: recipientId, dedupeKey: rule.dedupeKey(subject) })
        .onConflictDoNothing()
        .returning({ dedupeKey: pushNotice.dedupeKey });
      if (claimed.length === 0) {
        return;
      }
      await this.pushService.deliver(tokens, rule.compose(subject));
    } catch (error) {
      // Kind and error name only: no token, handle or text reaches the log.
      const name = error instanceof Error ? error.name : "unknown error";
      this.logger.warn(`Push of kind ${event.kind} was not sent (${name}).`);
    }
  }
}
