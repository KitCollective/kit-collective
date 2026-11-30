import {
  WAITLIST_SIGNUP_CAP,
  type WaitlistSignupRequest,
  waitlistSignupRequestSchema,
} from "@kit/api-contract";
import { waitlistSignup } from "@kit/db";
import { BadRequestException, HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { DB, type DbToken } from "../db/db.module.js";
import { InMemoryIpThrottle } from "../vision/in-memory-ip-throttle.js";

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

  constructor(@Inject(DB) private readonly db: DbToken) {}

  /**
   * Adds an e-mail to the waitlist. A known e-mail is left as it is and answered the same way, so
   * the endpoint does not tell anyone which addresses are on the list.
   */
  async signUp(rawBody: unknown, ip: string | undefined): Promise<void> {
    if (!this.throttle.tryConsume(ip?.trim() || "unknown")) {
      throw new HttpException("Too many requests", HttpStatus.TOO_MANY_REQUESTS);
    }
    const body = this.parse(rawBody);
    await this.db
      .insert(waitlistSignup)
      .values({ email: body.email, source: body.source })
      .onConflictDoNothing({ target: waitlistSignup.email });
  }

  private parse(rawBody: unknown): WaitlistSignupRequest {
    const result = waitlistSignupRequestSchema.safeParse(rawBody);
    if (!result.success) {
      throw new BadRequestException(result.error.flatten());
    }
    return result.data;
  }
}
