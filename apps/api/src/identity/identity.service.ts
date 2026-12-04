import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import {
  type AdminAuthEvents,
  type AdminPageQuery,
  type AuthEvents,
  type AuthSecurityDetections,
  adminAuthEventsSchema,
  authEventsSchema,
  authSecurityDetectionsSchema,
  type CookieConsent,
  type CookieConsentUpdate,
  cookieConsentSchema,
  cookieConsentUpdateSchema,
  type HandleAvailabilityResponse,
  handleAvailabilityResponseSchema,
  handleSchema,
  IDENTITY_CODE_LENGTH,
  IDENTITY_LINKED_PROVIDERS,
  type IdentityAccountUpdate,
  type IdentityAvatarUpload,
  type IdentityBlockedCollectors,
  type IdentityCodeAccepted,
  type IdentityExport,
  type IdentityLinkedAccount,
  type IdentityLinkedProvider,
  type IdentityMe,
  type IdentityPasswordChange,
  type IdentityPasswordResetAccepted,
  type IdentityPeerProfile,
  type IdentityPrefs,
  type IdentityPrefsUpdate,
  type IdentityProfileUpdate,
  type IdentityRole,
  type IdentityRoleErrorCode,
  type IdentitySession,
  type IdentityVerifyResponse,
  identityAccountUpdateSchema,
  identityAvatarUploadSchema,
  identityBlockedCollectorSchema,
  identityBlockedCollectorsSchema,
  identityCodeAcceptedSchema,
  identityCodeRequestSchema,
  identityCodeVerifySchema,
  identityCredentialsSchema,
  identityEmailChangeRequestSchema,
  identityEmailChangeVerifySchema,
  identityExportSchema,
  identityMeSchema,
  identityPasswordChangeSchema,
  identityPasswordResetAcceptedSchema,
  identityPasswordResetCompleteSchema,
  identityPasswordResetRequestSchema,
  identityPeerProfileSchema,
  identityPrefsSchema,
  identityPrefsUpdateSchema,
  identityProfileUpdateSchema,
  identityRoleErrorSchema,
  identitySessionSchema,
  identitySocialLoginSchema,
  identityVerifyRequestSchema,
  identityVerifyResponseSchema,
  type NotificationPrefs,
  notificationPrefsSchema,
  notificationPrefsUpdateSchema,
} from "@kit/api-contract";
import {
  account,
  authEvent,
  authSecurityDetection,
  catalogLabel,
  collectionShortcut,
  conversation,
  conversationMessage,
  conversationParticipant,
  country,
  entitlement,
  identityProvider,
  jerseyDraft,
  moderationBlock,
  notificationPreference,
  session,
  user,
  userJersey,
  userJerseyFavorite,
  userJerseyPatch,
  userJerseyPhoto,
  verification,
  visionLog,
  wishlistEntry,
} from "@kit/db";
import type { AuthEventKind } from "@kit/domain";
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  forwardRef,
  GoneException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import bcrypt from "bcryptjs";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { recordStaffAction } from "../audit/staff-audit.js";
import { BillingService } from "../billing/billing.service.js";
import { collectorImageContentType } from "../collection/image-content-type.js";
import { createMemoryObjectStore, type ObjectStoreAdapter } from "../collection/object-store.js";
import { createR2ObjectStore } from "../collection/r2-object-store.js";
import { forgetSeenJerseys } from "../collection/recently-seen.js";
import { requireBetterAuthSecret, requireBetterAuthUrl } from "../config/better-auth-env.js";
import { identityCodeExpiryMinutes, identityCodeMaxAttempts } from "../config/identity-code-env.js";
import { DB, type DbToken } from "../db/db.module.js";
import { ModerationService } from "../moderation/moderation.service.js";
import { loadNotificationPrefs, saveNotificationPrefs } from "../notify/notification-prefs.js";
import { NotifyService } from "../notify/notify.service.js";
import { throwAccountSuspended } from "./account-suspended.js";
import { AUTH, type AuthInstance } from "./auth.js";
import { AuthThrottleService, tooManyLoginAttempts } from "./auth-throttle.service.js";
import type { IdTokenVerifierAdapter, VerifiedIdToken } from "./id-token.adapter.js";
import { ID_TOKEN_VERIFIER } from "./id-token.token.js";
import {
  avatarObjectKeyForUser,
  avatarUrlForPeer,
  avatarUrlForUser,
  baseHandleFromEmail,
  isHandleEmail,
  isUniqueViolation,
  nextHandleCandidate,
} from "./identity.helpers.js";
import { bearerTokenFromAuthorization, type RequestAttribution } from "./request-headers.js";
import {
  type SentinelAdapter,
  type SentinelDetection,
  SentinelUnavailableError,
} from "./sentinel.adapter.js";
import { SENTINEL } from "./sentinel.token.js";

const { hash, compare } = bcrypt;

/** Cost-12 hash of `unknown-email-dummy` so unknown-email login does the same work as a miss. */
const UNKNOWN_EMAIL_DUMMY_HASH = "$2a$12$JVlUVacTaWZV1JKt5IGZdu3XbtkBe8srPl74IyGfJhM0LWsQiamwG";
const INVALID_EMAIL_OR_PASSWORD = "Invalid email or password";
const CODE_IDENTIFIER_PREFIX = "code:";
const EMAIL_CHANGE_IDENTIFIER_PREFIX = "email-change:";

const USER_ME_SELECT = {
  id: user.id,
  email: user.email,
  role: user.role,
  handle: user.handle,
  aboutMe: user.aboutMe,
  avatarObjectKey: user.avatarObjectKey,
  fullName: user.fullName,
  phone: user.phone,
  birthday: user.birthday,
  emailVerified: user.emailVerified,
  countryId: user.countryId,
  city: user.city,
  showCity: user.showCity,
} as const;

const USER_PREFS_SELECT = {
  pushEnabled: user.pushEnabled,
  privacyPersonalised: user.privacyPersonalised,
  privacyRecentlySeen: user.privacyRecentlySeen,
  newJerseysPrivate: user.newJerseysPrivate,
  locale: user.locale,
  appearance: user.appearance,
} as const;

const USER_COOKIE_SELECT = {
  cookieAnalysis: user.cookieAnalysis,
  cookieMarketing: user.cookieMarketing,
} as const;

export type JwtPayload = {
  sub: string;
  email: string;
  role: IdentityRole;
};

function formatBirthday(birthday: string | Date | null): string | null {
  if (birthday instanceof Date) {
    return birthday.toISOString().slice(0, 10);
  }
  return birthday;
}

function hasR2Config(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_BUCKET &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY,
  );
}

/** A refused delete that would leave no Staff account, with the same shape as a refused demote. */
function throwStaffGuard(code: IdentityRoleErrorCode, message: string): never {
  throw new HttpException(
    { statusCode: HttpStatus.CONFLICT, ...identityRoleErrorSchema.parse({ code, message }) },
    HttpStatus.CONFLICT,
  );
}

@Injectable()
export class IdentityService {
  private readonly objectStore: ObjectStoreAdapter;

  constructor(
    @Inject(DB) private readonly db: DbToken,
    @Inject(AUTH) private readonly auth: AuthInstance,
    @Inject(forwardRef(() => BillingService))
    private readonly billingService: BillingService,
    private readonly moderationService: ModerationService,
    private readonly notifyService: NotifyService,
    @Inject(ID_TOKEN_VERIFIER) private readonly idTokenVerifier: IdTokenVerifierAdapter,
    @Inject(SENTINEL) private readonly sentinel: SentinelAdapter,
    private readonly authThrottle: AuthThrottleService,
  ) {
    this.objectStore = hasR2Config() ? createR2ObjectStore() : createMemoryObjectStore();
  }

  async register(rawBody: unknown, attribution: RequestAttribution): Promise<IdentitySession> {
    const credentials = identityCredentialsSchema.parse(rawBody);
    const normalizedEmail = credentials.email.toLowerCase();
    const familyAllowed = await this.authThrottle.consumePublicWriteFamily(
      attribution.ipAddress,
      normalizedEmail,
    );
    if (!familyAllowed) {
      await this.rejectAuthThrottle(normalizedEmail, attribution);
    }

    const [existing] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, normalizedEmail))
      .limit(1);

    if (existing) {
      throw new ConflictException("Email already registered");
    }

    const passwordHash = await hash(credentials.password, 12);
    const assignedHandle = await this.assignUniqueHandle(normalizedEmail);

    const [created] = await this.db
      .insert(user)
      .values({
        email: normalizedEmail,
        passwordHash,
        name: assignedHandle,
        handle: assignedHandle,
        emailVerified: false,
      })
      .returning(USER_ME_SELECT);

    if (!created) {
      throw new ConflictException("Email already registered");
    }

    const accessToken = await this.createSessionToken(created.id);
    await this.sendAuthMail(created.id, created.email, "verify");
    return await this.buildSession(created, accessToken);
  }

  async login(rawBody: unknown, attribution: RequestAttribution): Promise<IdentitySession> {
    const credentials = identityCredentialsSchema.parse(rawBody);
    const normalizedEmail = credentials.email.toLowerCase();
    const familyAllowed = await this.authThrottle.consumeLoginFamily(attribution.ipAddress);
    const emailLocked = await this.authThrottle.isEmailLocked(normalizedEmail);

    if (!familyAllowed || emailLocked) {
      await this.rejectAuthThrottle(normalizedEmail, attribution);
    }

    const [found] = await this.db
      .select({
        ...USER_ME_SELECT,
        passwordHash: user.passwordHash,
      })
      .from(user)
      .where(eq(user.email, normalizedEmail))
      .limit(1);

    if (!found) {
      await compare(credentials.password, UNKNOWN_EMAIL_DUMMY_HASH);
      await this.authThrottle.recordEmailFailure(normalizedEmail);
      await this.recordAuthEvent({
        kind: "failure",
        userId: null,
        ipAddress: attribution.ipAddress,
        userAgent: attribution.userAgent,
      });
      throw new UnauthorizedException(INVALID_EMAIL_OR_PASSWORD);
    }

    const valid = await compare(credentials.password, found.passwordHash);
    if (!valid) {
      await this.authThrottle.recordEmailFailure(normalizedEmail);
      await this.recordAuthEvent({
        kind: "failure",
        userId: found.id,
        ipAddress: attribution.ipAddress,
        userAgent: attribution.userAgent,
      });
      throw new UnauthorizedException(INVALID_EMAIL_OR_PASSWORD);
    }

    const { passwordHash: _passwordHash, ...sessionRow } = found;
    const accessToken = await this.createSessionToken(found.id);
    await this.recordAuthEvent({
      kind: "login",
      userId: found.id,
      ipAddress: attribution.ipAddress,
      userAgent: attribution.userAgent,
    });
    return await this.buildSession(sessionRow, accessToken);
  }

  async socialLogin(rawBody: unknown, attribution: RequestAttribution): Promise<IdentitySession> {
    const parsed = identitySocialLoginSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException("Invalid social login");
    }
    const body = parsed.data;

    const ipFamilyAllowed = await this.authThrottle.consumeLoginFamily(attribution.ipAddress);
    if (!ipFamilyAllowed) {
      await this.rejectAuthThrottle(null, attribution);
    }

    let claims: VerifiedIdToken;
    try {
      claims = await this.idTokenVerifier.verify(body.provider, body.idToken);
    } catch {
      await this.recordAuthEvent({ kind: "failure", userId: null, provider: body.provider });
      throw new UnauthorizedException("Invalid social login");
    }

    if (!claims.emailVerified) {
      await this.recordAuthEvent({ kind: "failure", userId: null, provider: body.provider });
      throw new UnauthorizedException("Unverified social email");
    }

    const normalizedEmail = claims.email.toLowerCase();
    const emailRequestAllowed = await this.authThrottle.consumeEmailRequestFamily(normalizedEmail);
    if (!emailRequestAllowed) {
      await this.rejectAuthThrottle(normalizedEmail, attribution);
    }

    const [existingLink] = await this.db
      .select({ userId: identityProvider.userId })
      .from(identityProvider)
      .where(
        and(
          eq(identityProvider.provider, body.provider),
          eq(identityProvider.providerUserId, claims.providerUserId),
        ),
      )
      .limit(1);

    if (existingLink) {
      const [linkedUser] = await this.db
        .select(USER_ME_SELECT)
        .from(user)
        .where(eq(user.id, existingLink.userId))
        .limit(1);
      if (!linkedUser) {
        throw new UnauthorizedException("Invalid social login");
      }
      await this.persistProviderLink({
        userId: linkedUser.id,
        provider: body.provider,
        providerUserId: claims.providerUserId,
      });
      const accessToken = await this.createSessionToken(linkedUser.id);
      await this.recordAuthEvent({
        kind: "login",
        userId: linkedUser.id,
        provider: body.provider,
      });
      return await this.buildSession(linkedUser, accessToken);
    }

    const [existingUser] = await this.db
      .select(USER_ME_SELECT)
      .from(user)
      .where(eq(user.email, normalizedEmail))
      .limit(1);

    if (existingUser) {
      // Before the e-mail is marked verified and the provider linked.
      await this.refuseSuspended(existingUser.id);
      const [updated] = await this.db
        .update(user)
        .set({ emailVerified: true })
        .where(eq(user.id, existingUser.id))
        .returning(USER_ME_SELECT);
      if (!updated) {
        throw new UnauthorizedException("Invalid social login");
      }
      await this.persistProviderLink({
        userId: updated.id,
        provider: body.provider,
        providerUserId: claims.providerUserId,
      });
      const accessToken = await this.createSessionToken(updated.id);
      await this.recordAuthEvent({
        kind: "login",
        userId: updated.id,
        provider: body.provider,
      });
      return await this.buildSession(updated, accessToken);
    }

    const passwordHash = await hash(randomBytes(32).toString("hex"), 12);
    const assignedHandle = await this.assignUniqueHandle(normalizedEmail);
    const [created] = await this.db
      .insert(user)
      .values({
        email: normalizedEmail,
        passwordHash,
        name: assignedHandle,
        handle: assignedHandle,
        emailVerified: true,
      })
      .returning(USER_ME_SELECT);

    if (!created) {
      throw new ConflictException("Email already registered");
    }

    await this.persistProviderLink({
      userId: created.id,
      provider: body.provider,
      providerUserId: claims.providerUserId,
    });
    const accessToken = await this.createSessionToken(created.id);
    await this.recordAuthEvent({
      kind: "login",
      userId: created.id,
      provider: body.provider,
    });
    return await this.buildSession(created, accessToken);
  }

  /**
   * Sends a six-digit sign-in code. The answer is the same for a new and an existing e-mail,
   * and a new code replaces (invalidates) the previous one for that e-mail.
   */
  async requestCode(
    rawBody: unknown,
    attribution: RequestAttribution,
  ): Promise<IdentityCodeAccepted> {
    const parsed = identityCodeRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException("Invalid email");
    }
    const normalizedEmail = parsed.data.email.toLowerCase();
    const familyAllowed = await this.authThrottle.consumePublicWriteFamily(
      attribution.ipAddress,
      normalizedEmail,
    );
    if (!familyAllowed) {
      await this.rejectAuthThrottle(normalizedEmail, attribution);
    }

    const code = randomInt(0, 10 ** IDENTITY_CODE_LENGTH)
      .toString()
      .padStart(IDENTITY_CODE_LENGTH, "0");
    const identifier = `${CODE_IDENTIFIER_PREFIX}${normalizedEmail}`;
    await this.db.transaction(async (tx) => {
      // Two parallel requests for one address would both delete nothing and both insert. The lock
      // makes the second wait, then replace the first, so one live code is left.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${identifier}))`);
      await tx.delete(verification).where(eq(verification.identifier, identifier));
      await tx.insert(verification).values({
        id: randomBytes(16).toString("hex"),
        identifier,
        value: this.hashSignInCode(normalizedEmail, code),
        expiresAt: new Date(Date.now() + identityCodeExpiryMinutes() * 60 * 1000),
      });
    });
    await this.notifyService.send({ kind: "code", to: normalizedEmail, data: { code } });
    return identityCodeAcceptedSchema.parse({ accepted: true });
  }

  /**
   * A correct code registers a new collector or signs in the existing one (also one created with
   * a password) and marks the e-mail verified. 401 wrong code, 410 expired or none, 429 too many.
   */
  async verifyCode(rawBody: unknown, attribution: RequestAttribution): Promise<IdentitySession> {
    const parsed = identityCodeVerifySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException("Invalid code");
    }
    const normalizedEmail = parsed.data.email.toLowerCase();
    if (!(await this.authThrottle.consumeLoginFamily(attribution.ipAddress))) {
      await this.rejectAuthThrottle(normalizedEmail, attribution);
    }

    const identifier = `${CODE_IDENTIFIER_PREFIX}${normalizedEmail}`;
    const [row] = await this.db
      .select()
      .from(verification)
      .where(eq(verification.identifier, identifier))
      .orderBy(desc(verification.createdAt))
      .limit(1);

    if (!row || row.expiresAt.getTime() <= Date.now()) {
      if (row) {
        await this.db.delete(verification).where(eq(verification.id, row.id));
      }
      throw new GoneException("Code expired");
    }

    // Count this guess before judging it, so parallel guesses cannot all read an empty budget.
    await this.authThrottle.recordCodeAttempt(row.id);
    if ((await this.authThrottle.countCodeAttempts(row.id)) > identityCodeMaxAttempts()) {
      await this.db.delete(verification).where(eq(verification.id, row.id));
      await this.recordAuthEvent({
        kind: "lockout",
        userId: await this.findUserIdByEmail(normalizedEmail),
        ipAddress: attribution.ipAddress,
        userAgent: attribution.userAgent,
      });
      throw tooManyLoginAttempts();
    }

    const given = Buffer.from(this.hashSignInCode(normalizedEmail, parsed.data.code));
    const expected = Buffer.from(row.value);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      await this.recordAuthEvent({
        kind: "failure",
        userId: await this.findUserIdByEmail(normalizedEmail),
        ipAddress: attribution.ipAddress,
        userAgent: attribution.userAgent,
      });
      throw new UnauthorizedException("Invalid code");
    }

    // Single use: only the request that deletes the row signs in.
    const consumed = await this.db
      .delete(verification)
      .where(eq(verification.identifier, identifier))
      .returning({ id: verification.id });
    if (consumed.length === 0) {
      throw new GoneException("Code expired");
    }

    const collector = await this.findOrCreateVerifiedCollector(normalizedEmail);
    const accessToken = await this.createSessionToken(collector.id);
    await this.recordAuthEvent({
      kind: "login",
      userId: collector.id,
      ipAddress: attribution.ipAddress,
      userAgent: attribution.userAgent,
    });
    return await this.buildSession(collector, accessToken);
  }

  /**
   * Mails a six-digit code to the NEW address of a signed-in collector. The answer is the same
   * whether or not that address belongs to someone else: the clash is only reported once the
   * correct code proves the person owns the mailbox. A new code replaces the previous one.
   */
  async requestEmailChange(
    userId: string,
    rawBody: unknown,
    attribution: RequestAttribution,
  ): Promise<IdentityCodeAccepted> {
    const parsed = identityEmailChangeRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException("Invalid email");
    }
    const newEmail = parsed.data.email.toLowerCase();

    const [current] = await this.db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!current) {
      throw new UnauthorizedException();
    }
    if (current.email === newEmail) {
      throw new BadRequestException("Email is already the account address");
    }

    if (!(await this.authThrottle.consumePublicWriteFamily(attribution.ipAddress, newEmail))) {
      await this.rejectAuthThrottle(newEmail, attribution);
    }

    const code = randomInt(0, 10 ** IDENTITY_CODE_LENGTH)
      .toString()
      .padStart(IDENTITY_CODE_LENGTH, "0");
    const identifier = `${EMAIL_CHANGE_IDENTIFIER_PREFIX}${userId}`;
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${identifier}))`);
      await tx.delete(verification).where(eq(verification.identifier, identifier));
      await tx.insert(verification).values({
        id: randomBytes(16).toString("hex"),
        identifier,
        value: this.hashEmailChangeCode(userId, newEmail, code),
        expiresAt: new Date(Date.now() + identityCodeExpiryMinutes() * 60 * 1000),
      });
    });
    await this.notifyService.send({ kind: "email-change-code", to: newEmail, data: { code } });
    return identityCodeAcceptedSchema.parse({ accepted: true });
  }

  /**
   * A correct code switches the account to the new address and marks it verified; the session
   * stays. 401 wrong code, 410 expired or none, 429 too many guesses, 409 the address belongs to
   * another account.
   */
  async confirmEmailChange(
    userId: string,
    rawBody: unknown,
    attribution: RequestAttribution,
  ): Promise<IdentityMe> {
    const parsed = identityEmailChangeVerifySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException("Invalid code");
    }
    const newEmail = parsed.data.email.toLowerCase();
    if (!(await this.authThrottle.consumeLoginFamily(attribution.ipAddress))) {
      await this.rejectAuthThrottle(newEmail, attribution);
    }

    const identifier = `${EMAIL_CHANGE_IDENTIFIER_PREFIX}${userId}`;
    const [row] = await this.db
      .select()
      .from(verification)
      .where(eq(verification.identifier, identifier))
      .orderBy(desc(verification.createdAt))
      .limit(1);

    if (!row || row.expiresAt.getTime() <= Date.now()) {
      if (row) {
        await this.db.delete(verification).where(eq(verification.id, row.id));
      }
      throw new GoneException("Code expired");
    }

    await this.authThrottle.recordCodeAttempt(row.id);
    if ((await this.authThrottle.countCodeAttempts(row.id)) > identityCodeMaxAttempts()) {
      await this.db.delete(verification).where(eq(verification.id, row.id));
      await this.recordAuthEvent({
        kind: "lockout",
        userId,
        ipAddress: attribution.ipAddress,
        userAgent: attribution.userAgent,
      });
      throw tooManyLoginAttempts();
    }

    const given = Buffer.from(this.hashEmailChangeCode(userId, newEmail, parsed.data.code));
    const expected = Buffer.from(row.value);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      await this.recordAuthEvent({
        kind: "failure",
        userId,
        ipAddress: attribution.ipAddress,
        userAgent: attribution.userAgent,
      });
      throw new UnauthorizedException("Invalid code");
    }

    const consumed = await this.db
      .delete(verification)
      .where(eq(verification.identifier, identifier))
      .returning({ id: verification.id });
    if (consumed.length === 0) {
      throw new GoneException("Code expired");
    }

    // Only now, with the mailbox proven, may the answer say the address is taken.
    const [owner] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, newEmail))
      .limit(1);
    if (owner && owner.id !== userId) {
      throw new ConflictException("Email already registered");
    }

    const [previous] = await this.db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    const [updated] = await this.db
      .update(user)
      .set({ email: newEmail, emailVerified: true })
      .where(eq(user.id, userId))
      .returning(USER_ME_SELECT)
      .catch((error: unknown) => {
        // Lost a race against another account taking the address: the unique index decides.
        if (isUniqueViolation(error)) {
          throw new ConflictException("Email already registered");
        }
        throw error;
      });
    if (!updated) {
      throw new UnauthorizedException();
    }

    if (previous) {
      await this.notifyService.trySend({
        kind: "email-changed",
        to: previous.email,
        data: { newEmail },
      });
    }

    const linkedAccounts = await this.loadLinkedAccounts(userId);
    return this.toIdentityMe(updated, linkedAccounts);
  }

  private hashEmailChangeCode(userId: string, email: string, code: string): string {
    return createHmac("sha256", requireBetterAuthSecret())
      .update(`${EMAIL_CHANGE_IDENTIFIER_PREFIX}${userId}:${email}:${code}`)
      .digest("hex");
  }

  private hashSignInCode(email: string, code: string): string {
    return createHmac("sha256", requireBetterAuthSecret()).update(`${email}:${code}`).digest("hex");
  }

  private async findOrCreateVerifiedCollector(email: string) {
    const [found] = await this.db
      .select({ id: user.id, emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    if (found) {
      // A password set before the address was proven may belong to someone who does not own the
      // mailbox (pre-registration), so an unverified account loses it and its sessions here.
      const [existing] = await this.db
        .update(user)
        .set(
          found.emailVerified
            ? { emailVerified: true }
            : {
                emailVerified: true,
                passwordHash: await hash(randomBytes(32).toString("hex"), 12),
              },
        )
        .where(eq(user.id, found.id))
        .returning(USER_ME_SELECT);
      if (existing) {
        if (!found.emailVerified) {
          await this.db.delete(session).where(eq(session.userId, existing.id));
        }
        return existing;
      }
    }

    // No password exists for this collector; the column is not null, so it holds a random hash.
    const passwordHash = await hash(randomBytes(32).toString("hex"), 12);
    const assignedHandle = await this.assignUniqueHandle(email);
    const [created] = await this.db
      .insert(user)
      .values({
        email,
        passwordHash,
        name: assignedHandle,
        handle: assignedHandle,
        emailVerified: true,
      })
      .onConflictDoNothing({ target: user.email })
      .returning(USER_ME_SELECT);
    if (created) {
      return created;
    }

    // Another request created the same e-mail between our update and insert.
    const [raced] = await this.db.select(USER_ME_SELECT).from(user).where(eq(user.email, email));
    if (!raced) {
      throw new UnauthorizedException();
    }
    return raced;
  }

  async verifyEmail(rawBody: unknown): Promise<IdentityVerifyResponse> {
    const { token } = identityVerifyRequestSchema.parse(rawBody);
    const userId = await this.consumeAuthToken(token, "verify");
    await this.refuseSuspended(userId);
    await this.db.update(user).set({ emailVerified: true }).where(eq(user.id, userId));
    return identityVerifyResponseSchema.parse({ emailVerified: true });
  }

  async requestPasswordReset(
    rawBody: unknown,
    attribution: RequestAttribution,
  ): Promise<IdentityPasswordResetAccepted> {
    const { email } = identityPasswordResetRequestSchema.parse(rawBody);
    const normalizedEmail = email.toLowerCase();
    const familyAllowed = await this.authThrottle.consumePublicWriteFamily(
      attribution.ipAddress,
      normalizedEmail,
    );
    if (!familyAllowed) {
      await this.rejectAuthThrottle(normalizedEmail, attribution);
    }

    const [found] = await this.db
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(user.email, normalizedEmail))
      .limit(1);

    if (found) {
      await this.sendAuthMail(found.id, found.email, "reset");
    }

    return identityPasswordResetAcceptedSchema.parse({ accepted: true });
  }

  async completePasswordReset(rawBody: unknown): Promise<IdentityPasswordResetAccepted> {
    const { token, password } = identityPasswordResetCompleteSchema.parse(rawBody);
    const userId = await this.consumeAuthToken(token, "reset");
    await this.refuseSuspended(userId);
    const passwordHash = await hash(password, 12);
    await this.db.update(user).set({ passwordHash }).where(eq(user.id, userId));
    await this.db.delete(session).where(eq(session.userId, userId));
    await this.recordAuthEvent({ kind: "reset", userId });
    return identityPasswordResetAcceptedSchema.parse({ accepted: true });
  }

  async logout(userId: string, authorization: string | undefined): Promise<void> {
    const token = bearerTokenFromAuthorization(authorization);
    if (!token) {
      throw new UnauthorizedException();
    }

    const ctx = await this.auth.$context;
    await ctx.internalAdapter.deleteSession(token);
    await this.recordAuthEvent({ kind: "logout", userId });
  }

  async listOwnAuthEvents(userId: string): Promise<AuthEvents> {
    return this.listAuthEventsForUser(userId);
  }

  async listAllAuthEvents({ limit, offset }: AdminPageQuery): Promise<AdminAuthEvents> {
    const rows = await this.db
      .select({
        id: authEvent.id,
        kind: authEvent.kind,
        userId: authEvent.userId,
        provider: authEvent.provider,
        createdAt: authEvent.createdAt,
      })
      .from(authEvent)
      .orderBy(desc(authEvent.createdAt), desc(authEvent.id))
      .limit(limit)
      .offset(offset);

    return adminAuthEventsSchema.parse({
      total: await this.db.$count(authEvent),
      rows: this.parseAuthEvents(rows).events,
    });
  }

  async listCollectorAuthEvents(userId: string): Promise<AuthEvents> {
    await this.requireUser(userId);
    return this.listAuthEventsForUser(userId);
  }

  async listBlockedCollectors(userId: string): Promise<IdentityBlockedCollectors> {
    const rows = await this.db
      .select({ collectorId: user.id, handle: user.handle })
      .from(moderationBlock)
      .innerJoin(user, eq(user.id, moderationBlock.blockedId))
      .where(eq(moderationBlock.blockerId, userId))
      .orderBy(desc(moderationBlock.createdAt));

    return identityBlockedCollectorsSchema.parse({ collectors: rows });
  }

  /** Lifts only the caller's own block. Lifting one that is not there is already done. */
  async unblockCollector(userId: string, collectorId: string): Promise<void> {
    const parsed = identityBlockedCollectorSchema.shape.collectorId.safeParse(collectorId);
    if (!parsed.success) {
      throw new BadRequestException("Invalid collector id");
    }

    await this.db
      .delete(moderationBlock)
      .where(
        and(eq(moderationBlock.blockerId, userId), eq(moderationBlock.blockedId, parsed.data)),
      );
  }

  async revokeAllSessions(userId: string): Promise<void> {
    await this.requireUser(userId);
    await this.db.delete(session).where(eq(session.userId, userId));
  }

  /**
   * Staff ends every session of a User. The User's Auth events say a Staff member did it; the
   * Staff audit log says who. Both are written with the delete, or none of it happens.
   */
  async revokeAllSessionsAsStaff(actorId: string, userId: string): Promise<void> {
    await this.requireUser(userId);
    await this.db.transaction(async (tx) => {
      const ended = await tx
        .delete(session)
        .where(eq(session.userId, userId))
        .returning({ id: session.id });
      await tx.insert(authEvent).values({ userId, kind: "staff_revoke" });
      await recordStaffAction(tx, {
        actorId,
        action: "sessions.revoked",
        target: { type: "user", id: userId },
        before: null,
        after: { sessionsEnded: ended.length },
      });
    });
  }

  /** The stored detections. Reading them neither writes nor calls Sentinel. */
  async listAuthSecurityDetections({
    limit,
    offset,
  }: AdminPageQuery): Promise<AuthSecurityDetections> {
    const rows = await this.db
      .select({
        id: authSecurityDetection.id,
        kind: authSecurityDetection.kind,
        userId: authSecurityDetection.userId,
        summary: authSecurityDetection.summary,
        detectedAt: authSecurityDetection.detectedAt,
      })
      .from(authSecurityDetection)
      .orderBy(desc(authSecurityDetection.detectedAt), desc(authSecurityDetection.id))
      .limit(limit)
      .offset(offset);

    return authSecurityDetectionsSchema.parse({
      total: await this.db.$count(authSecurityDetection),
      rows: rows.map((row) => ({ ...row, detectedAt: row.detectedAt.toISOString() })),
    });
  }

  /** Pulls Sentinel and stores what it detected: all of it or none. */
  async refreshAuthSecurityDetections(): Promise<void> {
    const pulled = await this.pullSentinelDetections();
    await this.db.transaction(async (tx) => {
      for (const { sentinelId, kind, userId, summary, detectedAt } of pulled) {
        await tx
          .insert(authSecurityDetection)
          .values({
            sentinelId,
            kind,
            // Sentinel can name a user who has deleted the account since.
            userId: userId && sql`(select ${user.id} from ${user} where ${user.id} = ${userId})`,
            summary,
            detectedAt,
          })
          .onConflictDoUpdate({
            target: authSecurityDetection.sentinelId,
            set: {
              kind,
              userId: sql`excluded.user_id`,
              summary,
              detectedAt,
              updatedAt: new Date(),
            },
          });
      }
    });
  }

  private async pullSentinelDetections(): Promise<SentinelDetection[]> {
    try {
      return await this.sentinel.listDetections();
    } catch (error) {
      if (error instanceof SentinelUnavailableError) {
        throw new BadGatewayException(error.message, { cause: error });
      }
      throw error;
    }
  }

  async getMe(userId: string): Promise<IdentityMe> {
    const [found] = await this.db
      .select(USER_ME_SELECT)
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!found) {
      throw new UnauthorizedException();
    }

    const linkedAccounts = await this.loadLinkedAccounts(userId);
    return this.toIdentityMe(found, linkedAccounts);
  }

  async getPrefs(userId: string): Promise<IdentityPrefs> {
    const [found] = await this.db
      .select(USER_PREFS_SELECT)
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!found) {
      throw new UnauthorizedException();
    }

    return identityPrefsSchema.parse(found);
  }

  async updatePrefs(userId: string, rawBody: unknown): Promise<IdentityPrefs> {
    const body: IdentityPrefsUpdate = identityPrefsUpdateSchema.parse(rawBody);

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(user)
        .set({
          ...(body.pushEnabled !== undefined ? { pushEnabled: body.pushEnabled } : {}),
          ...(body.privacyPersonalised !== undefined
            ? { privacyPersonalised: body.privacyPersonalised }
            : {}),
          ...(body.privacyRecentlySeen !== undefined
            ? { privacyRecentlySeen: body.privacyRecentlySeen }
            : {}),
          ...(body.locale !== undefined ? { locale: body.locale } : {}),
          ...(body.newJerseysPrivate !== undefined
            ? { newJerseysPrivate: body.newJerseysPrivate }
            : {}),
          ...(body.appearance !== undefined ? { appearance: body.appearance } : {}),
        })
        .where(eq(user.id, userId))
        .returning(USER_PREFS_SELECT);

      // Off means off: the list goes in the same write as the switch.
      if (body.privacyRecentlySeen === false) {
        await forgetSeenJerseys(tx, userId);
      }
      return row;
    });

    if (!updated) {
      throw new UnauthorizedException();
    }

    return identityPrefsSchema.parse(updated);
  }

  async getNotificationPrefs(userId: string): Promise<NotificationPrefs> {
    return notificationPrefsSchema.parse(await loadNotificationPrefs(this.db, userId));
  }

  async updateNotificationPrefs(userId: string, rawBody: unknown): Promise<NotificationPrefs> {
    const parsed = notificationPrefsUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException("Invalid notification preferences");
    }
    return notificationPrefsSchema.parse(await saveNotificationPrefs(this.db, userId, parsed.data));
  }

  async getCookieConsent(userId: string): Promise<CookieConsent> {
    const [found] = await this.db
      .select(USER_COOKIE_SELECT)
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!found) {
      throw new UnauthorizedException();
    }

    return cookieConsentSchema.parse({
      analysis: found.cookieAnalysis,
      marketing: found.cookieMarketing,
    });
  }

  async updateCookieConsent(userId: string, rawBody: unknown): Promise<CookieConsent> {
    const body: CookieConsentUpdate = cookieConsentUpdateSchema.parse(rawBody);

    const [updated] = await this.db
      .update(user)
      .set({
        cookieAnalysis: body.analysis,
        cookieMarketing: body.marketing,
      })
      .where(eq(user.id, userId))
      .returning(USER_COOKIE_SELECT);

    if (!updated) {
      throw new UnauthorizedException();
    }

    return cookieConsentSchema.parse({
      analysis: updated.cookieAnalysis,
      marketing: updated.cookieMarketing,
    });
  }

  /**
   * The Collector's data export, for the Collector or for Staff on their request (`byStaff`). One
   * implementation for both. A Staff export is recorded before anything is read: no record, no
   * answer.
   */
  async exportAccountData(userId: string, byStaff?: { actorId: string }): Promise<IdentityExport> {
    if (byStaff) {
      await this.requireUser(userId);
      await recordStaffAction(this.db, {
        actorId: byStaff.actorId,
        action: "user.exported",
        target: { type: "user", id: userId },
        before: null,
        after: null,
      });
    }
    const [found] = await this.db
      .select({
        id: user.id,
        email: user.email,
        handle: user.handle,
        aboutMe: user.aboutMe,
        fullName: user.fullName,
        phone: user.phone,
        birthday: user.birthday,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!found) {
      throw new UnauthorizedException();
    }

    const jerseys = await this.db
      .select({ id: userJersey.id })
      .from(userJersey)
      .where(eq(userJersey.userId, userId));

    const birthday = formatBirthday(found.birthday);

    return identityExportSchema.parse({
      id: found.id,
      email: found.email,
      handle: found.handle,
      aboutMe: found.aboutMe,
      fullName: found.fullName,
      phone: found.phone,
      birthday,
      userJerseyIds: jerseys.map((row) => row.id),
      notificationPrefs: await loadNotificationPrefs(this.db, userId),
    });
  }

  async updateAccount(userId: string, rawBody: unknown): Promise<IdentityMe> {
    const body: IdentityAccountUpdate = identityAccountUpdateSchema.parse(rawBody);

    const [updated] = await this.db
      .update(user)
      .set({
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.birthday !== undefined ? { birthday: body.birthday } : {}),
      })
      .where(eq(user.id, userId))
      .returning(USER_ME_SELECT);

    if (!updated) {
      throw new UnauthorizedException();
    }

    const linkedAccounts = await this.loadLinkedAccounts(userId);
    return this.toIdentityMe(updated, linkedAccounts);
  }

  async changePassword(userId: string, rawBody: unknown): Promise<void> {
    const body: IdentityPasswordChange = identityPasswordChangeSchema.parse(rawBody);

    const [found] = await this.db
      .select({ passwordHash: user.passwordHash })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!found) {
      throw new UnauthorizedException();
    }

    const valid = await compare(body.currentPassword, found.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Current password is incorrect");
    }

    const passwordHash = await hash(body.newPassword, 12);
    await this.db.update(user).set({ passwordHash }).where(eq(user.id, userId));
  }

  /**
   * Deletes an account, by the Collector themselves or by Staff on their request (`byStaff`). One
   * implementation for both. Refuses the last Staff account, and Staff deleting themselves here;
   * the Staff rows are locked while it counts, so two deletes cannot each leave the other as the
   * last one.
   */
  async deleteAccount(
    userId: string,
    byStaff?: { actorId: string; reason: string },
  ): Promise<void> {
    const [account] = await this.db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (byStaff && !account) {
      throw new NotFoundException("User not found");
    }
    // Composed before the data is removed; it carries the address and nothing else.
    const deliverConfirmation = account
      ? this.notifyService.prepare({ kind: "account-deleted", to: account.email, data: {} })
      : undefined;

    const ownedJerseys = await this.db
      .select({ id: userJersey.id })
      .from(userJersey)
      .where(eq(userJersey.userId, userId));

    const ownedJerseyIds = ownedJerseys.map((row) => row.id);

    const participantConversations = await this.db
      .select({ id: conversation.id })
      .from(conversation)
      .where(
        or(eq(conversation.lowerCollectorId, userId), eq(conversation.upperCollectorId, userId)),
      );

    const conversationIds = participantConversations.map((row) => row.id);

    await this.db.transaction(async (tx) => {
      const staff = await tx
        .select({ id: user.id, suspendedAt: user.suspendedAt })
        .from(user)
        .where(eq(user.role, "admin"))
        .orderBy(asc(user.id))
        .for("update");
      const isStaff = staff.some((row) => row.id === userId);
      // A Suspended Staff account cannot sign in, so it does not count as one that remains.
      const activeStaff = staff.filter((row) => row.suspendedAt === null);
      if (byStaff && byStaff.actorId === userId) {
        throwStaffGuard("SELF_DELETE", "You cannot delete your own account from Admin.");
      }
      if (activeStaff.some((row) => row.id === userId) && activeStaff.length <= 1) {
        throwStaffGuard("LAST_ADMIN_DELETE", "At least one Staff access account must remain.");
      }
      if (byStaff) {
        await recordStaffAction(tx, {
          actorId: byStaff.actorId,
          action: "user.deleted",
          target: { type: "user", id: userId },
          before: { role: isStaff ? "admin" : "user" },
          after: null,
          reason: byStaff.reason,
        });
      }

      if (conversationIds.length > 0) {
        await tx
          .delete(conversationMessage)
          .where(inArray(conversationMessage.conversationId, conversationIds));
        await tx
          .delete(conversationParticipant)
          .where(inArray(conversationParticipant.conversationId, conversationIds));
        await tx.delete(conversation).where(inArray(conversation.id, conversationIds));
      }

      await tx.delete(userJerseyFavorite).where(eq(userJerseyFavorite.collectorId, userId));

      // visionLog and jerseyDraft reference user_jersey — delete before owned jerseys.
      await tx.delete(visionLog).where(eq(visionLog.userId, userId));
      await tx.delete(jerseyDraft).where(eq(jerseyDraft.userId, userId));

      if (ownedJerseyIds.length > 0) {
        await tx
          .delete(userJerseyFavorite)
          .where(inArray(userJerseyFavorite.userJerseyId, ownedJerseyIds));
        await tx
          .delete(userJerseyPhoto)
          .where(inArray(userJerseyPhoto.userJerseyId, ownedJerseyIds));
        await tx
          .delete(userJerseyPatch)
          .where(inArray(userJerseyPatch.userJerseyId, ownedJerseyIds));
        await tx.delete(userJersey).where(eq(userJersey.userId, userId));
      }

      // Blocks either way, wishes and the entitlement row belong to this account only. Reports
      // stay for Staff: they carry the id without a foreign key.
      await tx
        .delete(moderationBlock)
        .where(or(eq(moderationBlock.blockerId, userId), eq(moderationBlock.blockedId, userId)));
      await tx.delete(wishlistEntry).where(eq(wishlistEntry.userId, userId));
      await tx.delete(entitlement).where(eq(entitlement.userId, userId));
      await tx.delete(collectionShortcut).where(eq(collectionShortcut.userId, userId));
      await tx.delete(identityProvider).where(eq(identityProvider.userId, userId));
      await tx.delete(notificationPreference).where(eq(notificationPreference.userId, userId));
      await tx.delete(user).where(eq(user.id, userId));
    });

    await deliverConfirmation?.();
  }

  async getHandleAvailability(
    userId: string,
    rawQuery: unknown,
  ): Promise<HandleAvailabilityResponse> {
    const handle = this.parseHandleQuery(rawQuery);
    const status = await this.resolveHandleStatus(userId, handle);
    return handleAvailabilityResponseSchema.parse({ handle, status });
  }

  async updateProfile(userId: string, rawBody: unknown): Promise<IdentityMe> {
    const body: IdentityProfileUpdate = identityProfileUpdateSchema.parse(rawBody);

    const [current] = await this.db
      .select({
        email: user.email,
        handle: user.handle,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!current) {
      throw new UnauthorizedException();
    }

    if (body.handle !== undefined) {
      if (isHandleEmail(body.handle, current.email)) {
        throw new BadRequestException("Handle cannot be your email");
      }

      const status = await this.resolveHandleStatus(userId, body.handle);
      if (status === "taken") {
        throw new ConflictException("Handle is taken");
      }
    }

    if (body.countryId !== undefined && body.countryId !== null) {
      const [countryRow] = await this.db
        .select({ id: country.id })
        .from(country)
        .where(eq(country.id, body.countryId))
        .limit(1);

      if (!countryRow) {
        throw new BadRequestException("Unknown country");
      }
    }

    const [updated] = await this.db
      .update(user)
      .set({
        ...(body.handle !== undefined ? { handle: body.handle } : {}),
        ...(body.aboutMe !== undefined ? { aboutMe: body.aboutMe } : {}),
        ...(body.countryId !== undefined ? { countryId: body.countryId } : {}),
        ...(body.city !== undefined ? { city: body.city } : {}),
        ...(body.showCity !== undefined ? { showCity: body.showCity } : {}),
      })
      .where(eq(user.id, userId))
      .returning(USER_ME_SELECT);

    if (!updated) {
      throw new UnauthorizedException();
    }

    const linkedAccounts = await this.loadLinkedAccounts(userId);
    return this.toIdentityMe(updated, linkedAccounts);
  }

  async uploadAvatar(userId: string, rawBody: unknown): Promise<IdentityMe> {
    const body: IdentityAvatarUpload = identityAvatarUploadSchema.parse(rawBody);
    const bytes = Buffer.from(body.contentBase64, "base64");
    if (bytes.length === 0) {
      throw new BadRequestException("Avatar content is empty");
    }
    if (!collectorImageContentType(bytes)) {
      throw new BadRequestException("Avatar is not a JPEG, PNG, WebP or HEIC image");
    }

    const objectKey = avatarObjectKeyForUser(userId);
    await this.objectStore.putObject(objectKey, Uint8Array.from(bytes));

    const exists = await this.objectStore.objectExists(objectKey);
    if (!exists) {
      throw new BadRequestException(`Object store missing key after put: ${objectKey}`);
    }

    const [updated] = await this.db
      .update(user)
      .set({ avatarObjectKey: objectKey })
      .where(eq(user.id, userId))
      .returning(USER_ME_SELECT);

    if (!updated) {
      throw new UnauthorizedException();
    }

    const linkedAccounts = await this.loadLinkedAccounts(userId);
    return this.toIdentityMe(updated, linkedAccounts, avatarUrlForUser());
  }

  async getAvatarBytes(userId: string): Promise<Uint8Array> {
    const [found] = await this.db
      .select({
        avatarObjectKey: user.avatarObjectKey,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!found?.avatarObjectKey) {
      throw new NotFoundException("Avatar not found");
    }

    if (!found.avatarObjectKey.startsWith(`user/${userId}/`)) {
      throw new NotFoundException("Avatar not found");
    }

    if (found.avatarObjectKey.includes("/kit/")) {
      throw new NotFoundException("Avatar not found");
    }

    const bytes = await this.objectStore.getObject(found.avatarObjectKey);
    if (!bytes) {
      throw new NotFoundException("Avatar bytes missing");
    }

    return bytes;
  }

  async getPeerProfileByHandle(viewerId: string, rawHandle: string): Promise<IdentityPeerProfile> {
    const handle = handleSchema.parse(rawHandle);
    const [peerRow] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.handle, handle))
      .limit(1);

    if (!peerRow) {
      throw new NotFoundException("Peer not found");
    }

    return this.getPeerProfile(viewerId, peerRow.id);
  }

  async getPeerProfile(viewerId: string, peerUserId: string): Promise<IdentityPeerProfile> {
    // A Collector reads their own peer view (Se som andre); blocks are between two Collectors.
    if (peerUserId !== viewerId && (await this.moderationService.isBlocked(viewerId, peerUserId))) {
      throw new NotFoundException("Peer not found");
    }

    const [peerRow] = await this.db
      .select({
        id: user.id,
        handle: user.handle,
        aboutMe: user.aboutMe,
        avatarObjectKey: user.avatarObjectKey,
        countryId: user.countryId,
        city: user.city,
        showCity: user.showCity,
      })
      .from(user)
      .where(eq(user.id, peerUserId))
      .limit(1);

    if (!peerRow) {
      throw new NotFoundException("Peer not found");
    }

    const countryLabel = await this.resolveCountryLabel(peerRow.countryId);

    return identityPeerProfileSchema.parse({
      id: peerRow.id,
      handle: peerRow.handle,
      aboutMe: peerRow.aboutMe,
      avatarUrl: peerRow.avatarObjectKey ? avatarUrlForPeer(peerRow.id) : null,
      countryLabel,
      city: peerRow.city,
      showCity: peerRow.showCity,
    });
  }

  async getPeerAvatarBytes(viewerId: string, peerUserId: string): Promise<Uint8Array> {
    await this.getPeerProfile(viewerId, peerUserId);

    const [found] = await this.db
      .select({
        avatarObjectKey: user.avatarObjectKey,
      })
      .from(user)
      .where(eq(user.id, peerUserId))
      .limit(1);

    if (!found?.avatarObjectKey) {
      throw new NotFoundException("Avatar not found");
    }

    if (!found.avatarObjectKey.startsWith(`user/${peerUserId}/`)) {
      throw new NotFoundException("Avatar not found");
    }

    const bytes = await this.objectStore.getObject(found.avatarObjectKey);
    if (!bytes) {
      throw new NotFoundException("Avatar bytes missing");
    }

    return bytes;
  }

  private parseHandleQuery(rawQuery: unknown): string {
    if (typeof rawQuery !== "object" || rawQuery === null) {
      throw new BadRequestException("handle query parameter is required");
    }

    const handleValue = Object.getOwnPropertyDescriptor(rawQuery, "handle")?.value;
    if (typeof handleValue !== "string") {
      throw new BadRequestException("handle query parameter is required");
    }

    try {
      return handleSchema.parse(handleValue);
    } catch {
      throw new BadRequestException("handle query parameter is invalid");
    }
  }

  private async resolveHandleStatus(
    userId: string,
    handle: string,
  ): Promise<HandleAvailabilityResponse["status"]> {
    const [current] = await this.db
      .select({ handle: user.handle, email: user.email })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!current) {
      throw new UnauthorizedException();
    }

    if (handle === current.handle) {
      return "yours";
    }

    if (isHandleEmail(handle, current.email)) {
      return "taken";
    }

    const [existing] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.handle, handle))
      .limit(1);

    return existing ? "taken" : "available";
  }

  private async persistProviderLink(input: {
    userId: string;
    provider: IdentityLinkedProvider;
    providerUserId: string;
  }): Promise<void> {
    const [existingLink] = await this.db
      .select({ id: identityProvider.id })
      .from(identityProvider)
      .where(
        and(
          eq(identityProvider.provider, input.provider),
          eq(identityProvider.providerUserId, input.providerUserId),
        ),
      )
      .limit(1);

    if (!existingLink) {
      await this.db.insert(identityProvider).values({
        userId: input.userId,
        provider: input.provider,
        providerUserId: input.providerUserId,
      });
      await this.recordAuthEvent({
        kind: "provider_link",
        userId: input.userId,
        provider: input.provider,
      });
    }

    const [existingAccount] = await this.db
      .select({ id: account.id })
      .from(account)
      .where(
        and(eq(account.providerId, input.provider), eq(account.accountId, input.providerUserId)),
      )
      .limit(1);

    if (!existingAccount) {
      await this.db.insert(account).values({
        id: randomBytes(16).toString("hex"),
        accountId: input.providerUserId,
        providerId: input.provider,
        userId: input.userId,
      });
    }
  }

  private async assignUniqueHandle(email: string): Promise<string> {
    const base = baseHandleFromEmail(email);

    for (let attempt = 0; attempt < 100; attempt += 1) {
      const candidate = nextHandleCandidate(base, attempt);
      const [existing] = await this.db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.handle, candidate))
        .limit(1);

      if (!existing && !isHandleEmail(candidate, email)) {
        return candidate;
      }
    }

    throw new ConflictException("Could not assign a unique handle");
  }

  private async loadLinkedAccounts(userId: string): Promise<IdentityLinkedAccount[]> {
    const rows = await this.db
      .select({ provider: identityProvider.provider })
      .from(identityProvider)
      .where(eq(identityProvider.userId, userId));

    const linked = new Set(rows.map((row) => row.provider));

    return IDENTITY_LINKED_PROVIDERS.map((provider) => ({
      provider,
      linked: linked.has(provider),
    }));
  }

  private async resolveCountryLabel(countryId: string | null): Promise<string | null> {
    if (!countryId) {
      return null;
    }

    const rows = await this.db
      .select({
        label: catalogLabel.text,
        locale: catalogLabel.locale,
        kind: catalogLabel.kind,
      })
      .from(catalogLabel)
      .where(and(eq(catalogLabel.entityType, "country"), eq(catalogLabel.entityId, countryId)));

    const preferred = rows.find((row) => row.locale === "da" && row.kind === "label");
    if (preferred) {
      return preferred.label;
    }

    const fallback = rows.find((row) => row.kind === "label");
    return fallback?.label ?? null;
  }

  private async toIdentityMe(
    row: {
      id: string;
      email: string;
      role: IdentityRole;
      handle: string;
      aboutMe: string | null;
      avatarObjectKey: string | null;
      fullName: string | null;
      phone: string | null;
      birthday: string | Date | null;
      emailVerified: boolean;
      countryId: string | null;
      city: string | null;
      showCity: boolean;
    },
    linkedAccounts: IdentityLinkedAccount[],
    avatarUrlOverride?: string | null,
  ): Promise<IdentityMe> {
    const birthday = formatBirthday(row.birthday);
    const countryLabel = await this.resolveCountryLabel(row.countryId);
    const entitlement = await this.billingService.getEntitlementForUser(row.id);

    return identityMeSchema.parse({
      id: row.id,
      email: row.email,
      role: row.role,
      handle: row.handle,
      aboutMe: row.aboutMe,
      avatarUrl:
        avatarUrlOverride !== undefined
          ? avatarUrlOverride
          : row.avatarObjectKey
            ? avatarUrlForUser()
            : null,
      emailVerified: row.emailVerified,
      fullName: row.fullName,
      phone: row.phone,
      birthday,
      linkedAccounts,
      countryId: row.countryId,
      countryLabel,
      city: row.city,
      showCity: row.showCity,
      entitlement,
    });
  }

  private hashAuthToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private async sendAuthMail(
    userId: string,
    email: string,
    kind: "verify" | "reset",
  ): Promise<void> {
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + (kind === "reset" ? 60 : 24 * 60) * 60 * 1000);
    await this.db.delete(verification).where(eq(verification.identifier, `${kind}:${userId}`));
    await this.db.insert(verification).values({
      id: randomBytes(16).toString("hex"),
      identifier: `${kind}:${userId}`,
      value: this.hashAuthToken(token),
      expiresAt,
    });
    const origin = requireBetterAuthUrl().replace(/\/$/, "");
    await this.notifyService.send({
      kind,
      to: email,
      data: { url: `${origin}/${kind}?token=${token}` },
    });
  }

  private async consumeAuthToken(token: string, kind: "verify" | "reset"): Promise<string> {
    const hashed = this.hashAuthToken(token);
    const [row] = await this.db
      .select()
      .from(verification)
      .where(eq(verification.value, hashed))
      .limit(1);

    if (!row || !row.identifier.startsWith(`${kind}:`) || row.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException("Invalid or expired token");
    }

    await this.db.delete(verification).where(eq(verification.id, row.id));
    return row.identifier.slice(kind.length + 1);
  }

  /** Every route that signs a User in makes its session here, so a Suspended User gets none. */
  private async createSessionToken(userId: string): Promise<string> {
    await this.refuseSuspended(userId);
    const ctx = await this.auth.$context;
    const created = await ctx.internalAdapter.createSession(userId);
    if (!created?.token) {
      throw new UnauthorizedException();
    }
    return created.token;
  }

  private async refuseSuspended(userId: string): Promise<void> {
    const [row] = await this.db
      .select({ suspendedAt: user.suspendedAt })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (row && row.suspendedAt !== null) {
      throwAccountSuspended(HttpStatus.FORBIDDEN);
    }
  }

  private async listAuthEventsForUser(userId: string): Promise<AuthEvents> {
    const rows = await this.db
      .select({
        id: authEvent.id,
        kind: authEvent.kind,
        userId: authEvent.userId,
        provider: authEvent.provider,
        createdAt: authEvent.createdAt,
      })
      .from(authEvent)
      .where(eq(authEvent.userId, userId))
      .orderBy(desc(authEvent.createdAt));

    return this.parseAuthEvents(rows);
  }

  private parseAuthEvents(
    rows: Array<{
      id: string;
      kind: AuthEventKind;
      userId: string | null;
      provider: IdentityLinkedProvider | null;
      createdAt: Date;
    }>,
  ): AuthEvents {
    return authEventsSchema.parse({
      events: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        userId: row.userId,
        provider: row.provider,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  }

  private async requireUser(userId: string): Promise<void> {
    const [found] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!found) {
      throw new NotFoundException();
    }
  }

  private async rejectAuthThrottle(
    email: string | null,
    attribution: RequestAttribution,
  ): Promise<never> {
    const userId = email ? await this.findUserIdByEmail(email) : null;
    await this.recordAuthEvent({
      kind: "lockout",
      userId,
      ipAddress: attribution.ipAddress,
      userAgent: attribution.userAgent,
    });
    throw tooManyLoginAttempts();
  }

  private async findUserIdByEmail(email: string): Promise<string | null> {
    const [found] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    return found?.id ?? null;
  }

  private async recordAuthEvent(input: {
    kind: AuthEventKind;
    userId: string | null;
    provider?: IdentityLinkedProvider | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<void> {
    await this.db.insert(authEvent).values({
      kind: input.kind,
      userId: input.userId,
      provider: input.provider ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  }

  private async buildSession(
    row: {
      id: string;
      email: string;
      role: IdentityRole;
      handle: string;
      aboutMe: string | null;
      avatarObjectKey: string | null;
      fullName: string | null;
      phone: string | null;
      birthday: string | Date | null;
      emailVerified: boolean;
      countryId: string | null;
      city: string | null;
      showCity: boolean;
    },
    accessToken: string,
  ): Promise<IdentitySession> {
    const linkedAccounts = await this.loadLinkedAccounts(row.id);

    return identitySessionSchema.parse({
      accessToken,
      user: await this.toIdentityMe(row, linkedAccounts),
    });
  }
}
