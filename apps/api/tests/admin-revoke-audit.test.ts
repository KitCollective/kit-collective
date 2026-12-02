import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminStaffAuditListSchema,
  authEventsSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { authThrottleHit, createDb, resetDatabase, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const UNKNOWN = "550e8400-e29b-41d4-a716-446655440099";

type Account = { id: string; email: string; token: string };

describe("A Staff revoke is audited and shown in the Collector's Auth events", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let counter = 0;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  async function login(email: string): Promise<string> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body)).accessToken;
  }

  /** A Collector signed in on two devices. */
  async function collector(): Promise<Account & { second: string }> {
    counter += 1;
    const account = await register(`revoke-audit-${counter}@example.com`);
    return { ...account, second: await login(account.email) };
  }

  function revoke(userId: string, as: Account = staff) {
    return app.inject({
      method: "POST",
      url: `/v1/admin/collectors/${userId}/sessions/revoke`,
      headers: { authorization: `Bearer ${as.token}` },
    });
  }

  const me = (token: string) =>
    app.inject({
      method: "GET",
      url: "/v1/identity/me",
      headers: { authorization: `Bearer ${token}` },
    });

  async function records(userId: string) {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/audit?targetId=${userId}`,
      headers: { authorization: `Bearer ${staff.token}` },
    });
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  async function staffView(userId: string) {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/collectors/${userId}/auth-events`,
      headers: { authorization: `Bearer ${staff.token}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return authEventsSchema.parse(JSON.parse(response.body)).events;
  }

  async function ownView(token: string) {
    const response = await app.inject({
      method: "GET",
      url: "/v1/identity/auth-events",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return JSON.parse(response.body);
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

    staff = await register("revoke-audit-staff@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  beforeEach(async () => {
    // Every test signs people in from the same address.
    await db.delete(authThrottleHit);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("ends every session, records it, and adds a Staff event to the Collector's Auth events", async () => {
    const target = await collector();

    expect((await revoke(target.id)).statusCode).toBe(204);

    expect((await me(target.token)).statusCode).toBe(401);
    expect((await me(target.second)).statusCode).toBe(401);
    expect(await records(target.id)).toEqual([
      {
        id: expect.any(String),
        at: expect.any(String),
        actor: { id: staff.id, email: staff.email },
        action: "sessions.revoked",
        target: { type: "user", id: target.id, label: target.email },
        before: null,
        after: { sessionsEnded: 2 },
        reason: null,
      },
    ]);
    const kinds = (await staffView(target.id)).map((event) => event.kind);
    expect(kinds.filter((kind) => kind === "staff_revoke")).toHaveLength(1);
  });

  it("shows the Collector the Staff event without naming the Staff account", async () => {
    const target = await collector();
    await revoke(target.id);

    const own = await ownView(await login(target.email));
    const event = own.events.find((entry: { kind: string }) => entry.kind === "staff_revoke");
    expect(event).toEqual({
      id: expect.any(String),
      kind: "staff_revoke",
      userId: target.id,
      provider: null,
      createdAt: expect.any(String),
    });
    expect(JSON.stringify(own)).not.toContain(staff.id);
    expect(JSON.stringify(own)).not.toContain(staff.email);
  });

  it("is recorded also when the Collector had no session left", async () => {
    const target = await collector();
    await revoke(target.id);
    expect((await revoke(target.id)).statusCode).toBe(204);

    const [newest] = await records(target.id);
    expect(newest?.after).toEqual({ sessionsEnded: 0 });
  });

  it.each([
    ["an unknown User", () => revoke(UNKNOWN), 404],
    ["a bad id", () => revoke("not-an-id"), 400],
  ])("writes nothing for %s", async (_case, call, status) => {
    const before = await pool.query("SELECT count(*)::int AS n FROM auth_event");
    expect((await call()).statusCode).toBe(status);
    const after = await pool.query("SELECT count(*)::int AS n FROM auth_event");
    expect(after.rows[0].n).toBe(before.rows[0].n);
    expect(await records(UNKNOWN)).toEqual([]);
  });

  it("is not what a Collector's own revoke of every session writes", async () => {
    const target = await collector();
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/sessions/revoke-all",
      headers: { authorization: `Bearer ${target.token}` },
    });
    expect(response.statusCode).toBe(204);

    expect((await staffView(target.id)).map((event) => event.kind)).not.toContain("staff_revoke");
    expect(await records(target.id)).toEqual([]);
  });

  it("ends no session when the record cannot be written", async () => {
    const target = await collector();
    await pool.query(
      "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
    );
    try {
      expect((await revoke(target.id)).statusCode).toBe(500);
    } finally {
      await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
    }

    expect((await me(target.token)).statusCode).toBe(200);
    expect((await staffView(target.id)).map((event) => event.kind)).not.toContain("staff_revoke");
  });

  it("needs Staff", async () => {
    const target = await collector();
    const other = await collector();
    expect((await revoke(target.id, other)).statusCode).toBe(403);
    expect((await me(target.token)).statusCode).toBe(200);
  });
});
