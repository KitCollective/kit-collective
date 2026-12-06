import {
  NEWSLETTER_CONFIRM_CAP,
  type NewsletterConfirmResponse,
  newsletterConfirmRequestSchema,
} from "@kit/api-contract";
import { marketingConsentEvent, marketingConsentToken } from "@kit/db";
import { BadRequestException, HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import { DB, type DbToken } from "../db/db.module.js";
import { InMemoryIpThrottle } from "../vision/in-memory-ip-throttle.js";
import { hashConfirmationToken } from "./confirmation-token.js";
import { type ConsentTransaction, lockAddress, newsletterState } from "./consent-ledger.js";

const CONFIRMED: NewsletterConfirmResponse = { status: "confirmed" };
const EXPIRED: NewsletterConfirmResponse = { status: "expired" };

@Injectable()
export class NewsletterConfirmService {
  private readonly throttle = new InMemoryIpThrottle(NEWSLETTER_CONFIRM_CAP);

  constructor(@Inject(DB) private readonly db: DbToken) {}

  /**
   * The press of the confirm button. Appends `confirmed` once for a working link. `expired` covers
   * every link that no longer works: unknown, older than 7 days, or overtaken by a withdrawal or
   * suppression, which only a newer request can undo.
   */
  async confirm(rawBody: unknown, ip: string | undefined): Promise<NewsletterConfirmResponse> {
    if (!this.throttle.tryConsume(ip?.trim() || "unknown")) {
      throw new HttpException("Too many requests", HttpStatus.TOO_MANY_REQUESTS);
    }
    const parsed = newsletterConfirmRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const tokenHash = hashConfirmationToken(parsed.data.token);
    return this.db.transaction(async (tx) => {
      const request = await this.requestBehind(tx, tokenHash);
      if (!request) {
        return EXPIRED;
      }
      await lockAddress(tx, request.email);
      // Read under the lock: a press that ran just before this one has marked the link by now.
      const [link] = await tx
        .select({
          usedAt: marketingConsentToken.usedAt,
          isExpired: sql<boolean>`${marketingConsentToken.expiresAt} <= clock_timestamp()`,
        })
        .from(marketingConsentToken)
        .where(eq(marketingConsentToken.tokenHash, tokenHash))
        .for("update");
      if (!link || link.isExpired) {
        return EXPIRED;
      }
      const state = await newsletterState(tx, request.email);
      if (link.usedAt) {
        return state?.event === "confirmed" ? CONFIRMED : EXPIRED;
      }
      const isOvertaken =
        (state?.event === "withdrawn" || state?.event === "suppressed") &&
        state.occurredAt >= request.requestedAt;
      if (isOvertaken) {
        return EXPIRED;
      }
      await tx
        .update(marketingConsentToken)
        .set({ usedAt: sql`clock_timestamp()` })
        .where(eq(marketingConsentToken.tokenHash, tokenHash));
      if (state?.event !== "confirmed" || state.textVersion !== request.textVersion) {
        await tx.insert(marketingConsentEvent).values({
          email: request.email,
          purpose: "newsletter",
          channel: "email",
          event: "confirmed",
          requestId: request.requestId,
          surface: "web:confirm-page",
          textVersion: request.textVersion,
        });
      }
      return CONFIRMED;
    });
  }

  private async requestBehind(tx: ConsentTransaction, tokenHash: string) {
    const [request] = await tx
      .select({
        requestId: marketingConsentEvent.requestId,
        email: marketingConsentEvent.email,
        textVersion: marketingConsentEvent.textVersion,
        requestedAt: marketingConsentEvent.occurredAt,
      })
      .from(marketingConsentToken)
      .innerJoin(
        marketingConsentEvent,
        and(
          eq(marketingConsentEvent.requestId, marketingConsentToken.requestId),
          eq(marketingConsentEvent.event, "requested"),
        ),
      )
      .where(eq(marketingConsentToken.tokenHash, tokenHash))
      .limit(1);
    return request;
  }
}
