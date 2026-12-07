import { marketingConsentEvent, marketingConsentToken } from "@kit/db";
import { CONSENT_TEXT_VERSIONS, type ConsentSurface, type ConsentTextVersionId } from "@kit/domain";
import { Inject, Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import { DB, type DbToken } from "../db/db.module.js";
import { webBaseUrl, webLink } from "../notify/links.js";
import { NotifyService } from "../notify/notify.service.js";
import { hashConfirmationToken, newConfirmationToken } from "./confirmation-token.js";
import { type ConsentTransaction, lockAddress, newsletterState } from "./consent-ledger.js";

/** One `requested` event that may be owed a confirmation mail. */
export type ConfirmationRequest = {
  email: string;
  requestId: string;
  surface: ConsentSurface;
  textVersion: ConsentTextVersionId;
};

/** Confirmation mails one address may get within each span, counted from the ledger. */
const MAILS_PER_HOUR = 1;
const MAILS_PER_30_DAYS = 3;
/** The mail copy promises this ("Linket virker i 7 dage"). */
const LINK_LIFETIME = sql`interval '7 days'`;
/**
 * How long a link without a `confirmation_sent` counts as a mail on its way. Longer than any send
 * takes, so a link left behind by a process that died mid-send stops counting.
 */
const SENDING_WINDOW = sql`interval '2 minutes'`;

/**
 * Sends the confirmation mail of a signup, after the signup has been answered: neither the answer
 * nor its timing tells whether a mail went out. The link is stored before the send, which is what
 * holds the limits against signups arriving together; `confirmation_sent` is appended only for a
 * mail the mailer accepted. A restart during the send loses that mail, and a new signup asks again.
 */
@Injectable()
export class ConfirmationMailService implements OnModuleDestroy {
  private readonly logger = new Logger(ConfirmationMailService.name);
  private readonly pending = new Set<Promise<void>>();

  constructor(
    @Inject(DB) private readonly db: DbToken,
    private readonly notifyService: NotifyService,
  ) {}

  queue(request: ConfirmationRequest): void {
    const work: Promise<void> = this.deliver(request)
      .catch((error: unknown) => {
        // Kind and error name only: a mailer or database message can quote the address.
        const name = error instanceof Error ? error.name : "unknown error";
        this.logger.warn(`Mail of kind newsletter-confirm was not sent (${name}).`);
      })
      .finally(() => this.pending.delete(work));
    this.pending.add(work);
  }

  /** Resolves when every queued mail has been sent or given up. */
  async settled(): Promise<void> {
    await Promise.all(this.pending);
  }

  async onModuleDestroy(): Promise<void> {
    await this.settled();
  }

  private async deliver({ email, requestId, surface, textVersion }: ConfirmationRequest) {
    const site = webBaseUrl();
    if (!site) {
      return;
    }
    const blocker = this.notifyService.consentMailBlocker();
    if (blocker) {
      // No link and no `confirmation_sent`: the ledger shows a request that was never mailed.
      this.logger.warn(`Mail of kind newsletter-confirm NOT SENT: ${blocker}.`);
      return;
    }
    const token = newConfirmationToken();
    if (!(await this.reserve(email, requestId, token))) {
      return;
    }
    let accepted = false;
    try {
      accepted = await this.notifyService.send({
        kind: "newsletter-confirm",
        to: email,
        data: {
          textVersion,
          confirmUrl: webLink.newsletterConfirm(site, token),
          privacyUrl: webLink.page(site, CONSENT_TEXT_VERSIONS[textVersion].privacyLink.path),
        },
      });
    } finally {
      if (!accepted) {
        await this.db
          .delete(marketingConsentToken)
          .where(eq(marketingConsentToken.requestId, requestId));
      }
    }
    if (accepted) {
      await this.db.transaction(async (tx) => {
        await lockAddress(tx, email);
        await tx.insert(marketingConsentEvent).values({
          email,
          purpose: "newsletter",
          channel: "email",
          event: "confirmation_sent",
          requestId,
          surface,
          textVersion,
        });
      });
    }
  }

  /** Stores the link of a mail that may be sent. False: this address gets no mail now. */
  private reserve(email: string, requestId: string, token: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await lockAddress(tx, email);
      const state = await newsletterState(tx, email);
      if (state?.event === "confirmed" || state?.event === "suppressed") {
        return false;
      }
      if ((await this.isSending(tx, email)) || (await this.isAtLimit(tx, email))) {
        return false;
      }
      await tx.insert(marketingConsentToken).values({
        requestId,
        tokenHash: hashConfirmationToken(token),
        expiresAt: sql`clock_timestamp() + ${LINK_LIFETIME}`,
      });
      return true;
    });
  }

  private async isSending(tx: ConsentTransaction, email: string): Promise<boolean> {
    const result = await tx.execute(sql`
      select 1
      from ${marketingConsentToken}
      join ${marketingConsentEvent} on ${marketingConsentEvent.requestId} = ${marketingConsentToken.requestId}
      where ${marketingConsentEvent.email} = ${email}
        and ${marketingConsentEvent.event} = 'requested'
        and ${isNull(marketingConsentToken.usedAt)}
        and ${marketingConsentToken.expiresAt} > clock_timestamp() + ${LINK_LIFETIME} - ${SENDING_WINDOW}
        and not exists (
          select 1 from marketing_consent_event sent
          where sent.request_id = ${marketingConsentToken.requestId} and sent.event = 'confirmation_sent'
        )
      limit 1
    `);
    return result.rows.length > 0;
  }

  private async isAtLimit(tx: ConsentTransaction, email: string): Promise<boolean> {
    const [sent] = await tx
      .select({
        lastHour: sql<number>`count(*) filter (where ${marketingConsentEvent.occurredAt} > clock_timestamp() - interval '1 hour')::int`,
        last30Days: sql<number>`count(*)::int`,
      })
      .from(marketingConsentEvent)
      .where(
        and(
          eq(marketingConsentEvent.email, email),
          eq(marketingConsentEvent.purpose, "newsletter"),
          eq(marketingConsentEvent.event, "confirmation_sent"),
          sql`${marketingConsentEvent.occurredAt} > clock_timestamp() - interval '30 days'`,
        ),
      );
    return (sent?.lastHour ?? 0) >= MAILS_PER_HOUR || (sent?.last30Days ?? 0) >= MAILS_PER_30_DAYS;
  }
}
