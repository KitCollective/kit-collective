import { randomUUID } from "node:crypto";
import {
  WAITLIST_SIGNUP_CAP,
  type WaitlistSignupRequest,
  waitlistSignupRequestSchema,
} from "@kit/api-contract";
import { marketingConsentEvent, waitlistSignup } from "@kit/db";
import type { ConsentSurface } from "@kit/domain";
import { BadRequestException, HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { DB, type DbToken } from "../db/db.module.js";
import { InMemoryIpThrottle } from "../vision/in-memory-ip-throttle.js";
import { ConfirmationMailService } from "./confirmation-mail.service.js";

/** The forms that show a consent text, by the signup `source` they send. */
const CONSENT_FORM_SURFACES: ReadonlyMap<string, ConsentSurface> = new Map([
  ["hero", "web:hero"],
  ["closing", "web:closing"],
]);

/** The contract value is the default; `WAITLIST_SIGNUP_CAP` overrides it when it is a positive integer. */
export function waitlistSignupCap(raw: string | undefined): number {
  const parsed = Number(raw?.trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : WAITLIST_SIGNUP_CAP;
}

@Injectable()
export class WaitlistService {
  private readonly throttle = new InMemoryIpThrottle(
    waitlistSignupCap(process.env.WAITLIST_SIGNUP_CAP),
  );

  constructor(
    @Inject(DB) private readonly db: DbToken,
    private readonly confirmationMail: ConfirmationMailService,
  ) {}

  /**
   * Adds an e-mail to the waitlist. A known e-mail keeps its row and is answered the same way, so
   * the endpoint does not tell anyone which addresses are on the list. A signup under a consent
   * text also appends `requested` to the Consent ledger, which is not yet consent, and queues the
   * confirmation mail without waiting for it.
   */
  async signUp(rawBody: unknown, ip: string | undefined): Promise<void> {
    if (!this.throttle.tryConsume(ip?.trim() || "unknown")) {
      throw new HttpException("Too many requests", HttpStatus.TOO_MANY_REQUESTS);
    }
    const { email, source, textVersion } = this.parse(rawBody);
    const surface = textVersion ? this.consentSurface(source) : undefined;
    const requestId = randomUUID();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(waitlistSignup)
        .values({ email, source, consentTextVersion: textVersion })
        .onConflictDoNothing({ target: waitlistSignup.email });
      if (textVersion && surface) {
        await tx.insert(marketingConsentEvent).values({
          email,
          purpose: "newsletter",
          channel: "email",
          event: "requested",
          requestId,
          surface,
          textVersion,
        });
      }
    });
    if (textVersion && surface) {
      this.confirmationMail.queue({ email, requestId, surface, textVersion });
    }
  }

  private consentSurface(source: string): ConsentSurface {
    const surface = CONSENT_FORM_SURFACES.get(source);
    if (!surface) {
      throw new BadRequestException(`No consent form has the source "${source}"`);
    }
    return surface;
  }

  private parse(rawBody: unknown): WaitlistSignupRequest {
    const result = waitlistSignupRequestSchema.safeParse(rawBody);
    if (!result.success) {
      throw new BadRequestException(result.error.flatten());
    }
    return result.data;
  }
}
