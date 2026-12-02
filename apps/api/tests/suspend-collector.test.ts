import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminCollectorUserSchema,
  adminReportDrillSchema,
  adminStaffAuditListSchema,
  identityAccountSuspendedErrorSchema,
  identityRoleErrorSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { authThrottleHit, createDb, resetDatabase, session, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { recordedMails, resetRecordedMails } from "../dist/notify/recording-mailer.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const UNKNOWN = "550e8400-e29b-41d4-a716-446655440099";

type Account = { id: string; email: string; token: string };

describe("Staff can suspend a Collector and lift it (ticket 27)", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let counter = 0;

  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    expect(response.statusCode, response.body).toBe(201);
    const created = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: created.user.id, email, token: created.accessToken };
  }

  async function collector(): Promise<Account> {
    counter += 1;
    return register(`suspend-${counter}@example.com`);
  }

  async function makeStaff(): Promise<Account> {
    const account = await collector();
    await db.update(user).set({ role: "admin" }).where(eq(user.id, account.id));
    return account;
  }

  function suspend(userId: string, as: Account = staff, reason: unknown = "Spam in bids") {
    return app.inject({
      method: "POST",
      url: `/v1/admin/collectors/${userId}/suspend`,
      headers: auth(as.token),
      payload: { reason },
    });
  }

  function lift(userId: string, as: Account = staff, reason: unknown = "Talked it through") {
    return app.inject({
      method: "POST",
      url: `/v1/admin/collectors/${userId}/lift`,
      headers: auth(as.token),
      payload: { reason },
    });
  }

  function login(email: string) {
    return app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email, password: "password123" },
    });
  }

  const me = (token: string) =>
    app.inject({ method: "GET", url: "/v1/identity/me", headers: auth(token) });

  async function sessionCount(userId: string): Promise<number> {
    return (await db.select({ id: session.id }).from(session).where(eq(session.userId, userId)))
      .length;
  }

  async function records(userId: string) {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/audit?targetId=${userId}`,
      headers: auth(staff.token),
    });
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  function expectSuspended(response: { statusCode: number; body: string }, status: number) {
    expect(response.statusCode, response.body).toBe(status);
    const body = JSON.parse(response.body);
    expect(
      identityAccountSuspendedErrorSchema.parse({ code: body.code, message: body.message }),
    ).toEqual({ code: "ACCOUNT_SUSPENDED", message: expect.any(String) });
  }

  function latestCode(email: string): string {
    const mail = [...recordedMails]
      .reverse()
      .find((item) => item.to === email && /^\d{6} /.test(item.subject));
    if (!mail) {
      throw new Error(`No sign-in code was mailed to ${email}`);
    }
    return mail.subject.slice(0, 6);
  }

  function latestLinkToken(email: string, subject: string): string {
    const mail = [...recordedMails]
      .reverse()
      .find((item) => item.to === email && item.subject === subject);
    const token = new URL(mail?.text.trim() ?? "http://x").searchParams.get("token");
    if (!token) {
      throw new Error(`No "${subject}" link was mailed to ${email}`);
    }
    return token;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("suspend-staff@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  beforeEach(async () => {
    // Every test signs people in from the same address.
    await db.delete(authThrottleHit);
    resetRecordedMails();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("suspends with a reason, ends every session, records it and shows it on the drill", async () => {
    const target = await collector();
    const secondDevice = identitySessionSchema.parse(
      JSON.parse((await login(target.email)).body),
    ).accessToken;

    const response = await suspend(target.id);

    expect(response.statusCode, response.body).toBe(200);
    expect(adminCollectorUserSchema.parse(JSON.parse(response.body)).suspended).toEqual({
      at: expect.any(String),
      by: { id: staff.id, email: staff.email },
      reason: "Spam in bids",
    });
    expect(await sessionCount(target.id)).toBe(0);
    expect((await me(secondDevice)).statusCode).toBe(401);
    expect(await records(target.id)).toEqual([
      expect.objectContaining({
        action: "user.suspended",
        actor: expect.objectContaining({ id: staff.id }),
        target: expect.objectContaining({ type: "user", id: target.id }),
        before: { suspended: false },
        after: { suspended: true, sessionsEnded: 2, bidsDeclined: 0 },
        reason: "Spam in bids",
      }),
    ]);

    const drill = await app.inject({
      method: "GET",
      url: `/v1/admin/collectors/${target.id}`,
      headers: auth(staff.token),
    });
    expect(adminCollectorUserSchema.parse(JSON.parse(drill.body)).suspended?.reason).toBe(
      "Spam in bids",
    );
  });

  it("lifts with a reason, records it, and the Collector can sign in again", async () => {
    const target = await collector();
    expect((await suspend(target.id)).statusCode).toBe(200);

    const response = await lift(target.id);

    expect(response.statusCode, response.body).toBe(200);
    expect(adminCollectorUserSchema.parse(JSON.parse(response.body)).suspended).toBeNull();
    expect((await records(target.id))[0]).toEqual(
      expect.objectContaining({
        action: "user.suspension_lifted",
        before: { suspended: true },
        after: { suspended: false },
        reason: "Talked it through",
      }),
    );
    expect((await login(target.email)).statusCode).toBe(200);
  });

  it("a Collector who is not suspended shows no suspension on the drill", async () => {
    const target = await collector();
    const drill = await app.inject({
      method: "GET",
      url: `/v1/admin/collectors/${target.id}`,
      headers: auth(staff.token),
    });
    expect(adminCollectorUserSchema.parse(JSON.parse(drill.body)).suspended).toBeNull();
  });

  it("refuses a password sign-in with ACCOUNT_SUSPENDED and makes no session", async () => {
    const target = await collector();
    await suspend(target.id);

    expectSuspended(await login(target.email), 403);
    expect(await sessionCount(target.id)).toBe(0);
  });

  it("still answers a wrong password as a wrong password, so suspension does not leak", async () => {
    const target = await collector();
    await suspend(target.id);

    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email: target.email, password: "wrong-password" },
    });
    expect(response.statusCode).toBe(401);
    expect(JSON.parse(response.body).code).toBeUndefined();
  });

  it("refuses a sign-in code, even one mailed before the suspension", async () => {
    const target = await collector();
    const requestCode = () =>
      app.inject({ method: "POST", url: "/v1/identity/code", payload: { email: target.email } });
    await requestCode();
    const code = latestCode(target.email);
    await suspend(target.id);

    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/code/verify",
      payload: { email: target.email, code },
    });

    expectSuspended(response, 403);
    expect(await sessionCount(target.id)).toBe(0);
    // While suspended no mail reaches them, a new code included (ticket 28).
    const mailed = recordedMails.length;
    await requestCode();
    expect(recordedMails.slice(mailed).filter((mail) => mail.to === target.email)).toEqual([]);
  });

  it("refuses a social sign-in, both by a linked provider and by the same e-mail", async () => {
    const target = await collector();
    await suspend(target.id);

    const byEmail = await app.inject({
      method: "POST",
      url: "/v1/identity/social",
      payload: {
        provider: "google",
        idToken: `test:google:verified:${target.email}:gid-suspend-${target.id}`,
      },
    });
    expectSuspended(byEmail, 403);
    const [afterRefusal] = await db
      .select({ emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.id, target.id));
    expect(afterRefusal?.emailVerified).toBe(false);

    await lift(target.id);
    const linked = await app.inject({
      method: "POST",
      url: "/v1/identity/social",
      payload: {
        provider: "google",
        idToken: `test:google:verified:${target.email}:gid-suspend-${target.id}`,
      },
    });
    expect(linked.statusCode, linked.body).toBe(200);
    await suspend(target.id);

    const again = await app.inject({
      method: "POST",
      url: "/v1/identity/social",
      payload: {
        provider: "google",
        idToken: `test:google:verified:${target.email}:gid-suspend-${target.id}`,
      },
    });
    expectSuspended(again, 403);
    expect(await sessionCount(target.id)).toBe(0);
  });

  it("refuses e-mail verification and a password reset, and the password stays", async () => {
    const target = await collector();
    const verifyToken = latestLinkToken(target.email, "Bekræft din e-mail");
    await app.inject({
      method: "POST",
      url: "/v1/identity/password-reset",
      payload: { email: target.email },
    });
    const resetToken = latestLinkToken(target.email, "Nulstil adgangskode");
    await suspend(target.id);

    expectSuspended(
      await app.inject({
        method: "POST",
        url: "/v1/identity/verify",
        payload: { token: verifyToken },
      }),
      403,
    );
    expectSuspended(
      await app.inject({
        method: "POST",
        url: "/v1/identity/password-reset/complete",
        payload: { token: resetToken, password: "new-password-456" },
      }),
      403,
    );

    const [row] = await db
      .select({ emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.id, target.id));
    expect(row?.emailVerified).toBe(false);
    await lift(target.id);
    expect((await login(target.email)).statusCode).toBe(200);
  });

  it("ends a session that slipped through at its next call", async () => {
    const target = await collector();
    // A sign-in that finished between the suspend's revoke and its commit leaves a session.
    await db
      .update(user)
      .set({ suspendedAt: new Date(), suspendedBy: staff.id, suspendedReason: "Race" })
      .where(eq(user.id, target.id));

    expectSuspended(await me(target.token), 401);
  });

  it("a suspended Staff account cannot use Admin", async () => {
    const other = await makeStaff();
    await db
      .update(user)
      .set({ suspendedAt: new Date(), suspendedBy: staff.id, suspendedReason: "Race" })
      .where(eq(user.id, other.id));

    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/collectors/${staff.id}`,
      headers: auth(other.token),
    });
    expectSuspended(response, 401);
  });

  it("refuses suspending yourself", async () => {
    const response = await suspend(staff.id);

    expect(response.statusCode).toBe(409);
    expect(identityRoleErrorSchema.parse(pickError(response.body)).code).toBe("SELF_SUSPEND");
  });

  it("two Staff suspending each other at once never suspend the last one", async () => {
    const first = await makeStaff();
    const second = await makeStaff();
    // Only first and second are Staff for this test.
    await db.update(user).set({ role: "user" }).where(eq(user.id, staff.id));
    const holder = await pool.connect();
    try {
      // Hold the Staff rows, so both requests pass the session guard and then wait in turn.
      await holder.query("BEGIN");
      await holder.query(`SELECT id FROM "user" WHERE role = 'admin' FOR UPDATE`);
      const both = Promise.all([suspend(second.id, first), suspend(first.id, second)]);
      await new Promise((resolve) => setTimeout(resolve, 500));
      await holder.query("COMMIT");
      const [a, b] = await both;

      expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
      const loser = a.statusCode === 409 ? a : b;
      expect(identityRoleErrorSchema.parse(pickError(loser.body)).code).toBe("LAST_ADMIN_SUSPEND");
      const admins = await db
        .select({ suspendedAt: user.suspendedAt })
        .from(user)
        .where(eq(user.role, "admin"));
      expect(admins.filter((row) => row.suspendedAt === null)).toHaveLength(1);
    } finally {
      holder.release();
      await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    }
  });

  it("answers 409 for suspending a suspended Collector and for lifting one who is not", async () => {
    const target = await collector();

    expect((await lift(target.id)).statusCode).toBe(409);
    expect((await suspend(target.id)).statusCode).toBe(200);
    expect((await suspend(target.id)).statusCode).toBe(409);
    expect((await records(target.id)).map((row) => row.action)).toEqual(["user.suspended"]);
  });

  it("answers 404 for an unknown Collector, 400 without a reason, 403 for a Collector", async () => {
    const target = await collector();

    expect((await suspend(UNKNOWN)).statusCode).toBe(404);
    expect((await lift(UNKNOWN)).statusCode).toBe(404);
    expect((await suspend(target.id, staff, "  ")).statusCode).toBe(400);
    expect((await suspend(target.id, staff, "x".repeat(501))).statusCode).toBe(400);
    expect((await suspend(staff.id, target)).statusCode).toBe(403);
    expect(await records(target.id)).toEqual([]);
  });

  it("the report drill says whether the reported Collector is suspended", async () => {
    const reporter = await collector();
    const reported = await collector();
    const filed = await app.inject({
      method: "POST",
      url: `/v1/moderation/peers/${reported.id}/report`,
      headers: auth(reporter.token),
      payload: { reason: "spam" },
    });
    expect(filed.statusCode, filed.body).toBe(201);
    const reportId: string = JSON.parse(filed.body).reportId;
    const drill = async () =>
      adminReportDrillSchema.parse(
        JSON.parse(
          (
            await app.inject({
              method: "GET",
              url: `/v1/admin/reports/${reportId}`,
              headers: auth(staff.token),
            })
          ).body,
        ),
      );

    expect((await drill()).reported?.suspended).toBeNull();
    await suspend(reported.id);
    expect((await drill()).reported?.suspended).toEqual({
      at: expect.any(String),
      by: { id: staff.id, email: staff.email },
      reason: "Spam in bids",
    });
  });
});

function pickError(body: string): { code: unknown; message: unknown } {
  const parsed = JSON.parse(body);
  return { code: parsed.code, message: parsed.message };
}
