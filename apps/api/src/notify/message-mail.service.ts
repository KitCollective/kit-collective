import { conversationMessage, conversationParticipant, type Db, messageMail, user } from "@kit/db";
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { and, eq, isNull, lte } from "drizzle-orm";
import { DB } from "../db/db.module.js";
import { NotifyService } from "./notify.service.js";

/** How long a message stays unread before it is mailed (docs/design-system.md, mail 08). */
const DEFAULT_UNREAD_DELAY_MS = 15 * 60_000;
const LONGEST_SWEEP_INTERVAL_MS = 60_000;

type Waiting = { conversationId: string; recipientId: string; messageId: string };

/**
 * Mail 08: sent only if the message is still unread after 15 minutes, and at most once per
 * Conversation until it is opened. What is waiting is kept in the database, so a restart loses
 * nothing; each API process looks for due rows and claims a row before sending it.
 */
@Injectable()
export class MessageMailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MessageMailService.name);
  private readonly delayMs = Number(process.env.MESSAGE_MAIL_DELAY_MS) || DEFAULT_UNREAD_DELAY_MS;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly notifyService: NotifyService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(
      () => void this.sendDue(),
      Math.min(this.delayMs, LONGEST_SWEEP_INTERVAL_MS),
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** A new ordinary message. A Conversation already waiting or mailed keeps its first row. */
  async messageArrived(waiting: Waiting): Promise<void> {
    await this.db
      .insert(messageMail)
      .values({ ...waiting, dueAt: new Date(Date.now() + this.delayMs) })
      .onConflictDoNothing();
  }

  /** The Collector has seen the Conversation: nothing is owed, and the next message counts anew. */
  async conversationOpened(conversationId: string, recipientId: string): Promise<void> {
    await this.db
      .delete(messageMail)
      .where(
        and(
          eq(messageMail.conversationId, conversationId),
          eq(messageMail.recipientId, recipientId),
        ),
      );
  }

  private async sendDue(): Promise<void> {
    try {
      const due = await this.db
        .update(messageMail)
        .set({ sentAt: new Date() })
        .where(and(isNull(messageMail.sentAt), lte(messageMail.dueAt, new Date())))
        .returning({
          conversationId: messageMail.conversationId,
          recipientId: messageMail.recipientId,
          messageId: messageMail.messageId,
        });
      for (const waiting of due) {
        await this.sendOne(waiting);
      }
    } catch (error) {
      const name = error instanceof Error ? error.name : "unknown error";
      this.logger.warn(`Message mails were not looked for (${name}).`);
    }
  }

  private async sendOne({ conversationId, recipientId, messageId }: Waiting): Promise<void> {
    const [message] = await this.db
      .select({
        senderId: conversationMessage.senderId,
        senderHandle: user.handle,
        kind: conversationMessage.kind,
        body: conversationMessage.body,
        createdAt: conversationMessage.createdAt,
      })
      .from(conversationMessage)
      .innerJoin(user, eq(user.id, conversationMessage.senderId))
      .where(eq(conversationMessage.id, messageId))
      .limit(1);
    const [participant] = await this.db
      .select({
        lastReadAt: conversationParticipant.lastReadAt,
        hiddenAt: conversationParticipant.hiddenAt,
      })
      .from(conversationParticipant)
      .where(
        and(
          eq(conversationParticipant.conversationId, conversationId),
          eq(conversationParticipant.userId, recipientId),
        ),
      )
      .limit(1);
    if (!message) {
      return;
    }
    // Read or deleted between the message and now: the open that raced the row is caught here.
    const seenAt = [participant?.lastReadAt, participant?.hiddenAt];
    if (seenAt.some((at) => at && at >= message.createdAt)) {
      await this.conversationOpened(conversationId, recipientId);
      return;
    }
    const about = { senderHandle: message.senderHandle, conversationId };
    const text = message.body?.trim() || undefined;
    await this.notifyService.notifyCollector(
      {
        kind: "message-new",
        data: text
          ? { ...about, content: "text", text }
          : // A message without words is a photo, or else a jersey on its own.
            { ...about, content: message.kind === "image" ? "image" : "jersey" },
      },
      { recipientId, peerId: message.senderId },
    );
  }
}
