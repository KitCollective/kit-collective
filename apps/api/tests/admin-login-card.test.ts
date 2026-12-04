import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { identitySessionSchema } from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

// Ticket 52: what the Admin sign-in and reset cards rely on from /v1/identity.

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

async function register(app: NestFastifyApplication, email: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/identity/register",
    payload: { email, password: "password123" },
  });
  return identitySessionSchema.parse(JSON.parse(response.body));
}

async function grantStaffAccess(email: string) {
  const { db, pool } = createDb(DATABASE_URL);
  await db.update(user).set({ role: "admin" }).where(eq(user.email, email));
  await pool.end();
}

describe("Admin sign-in card over /v1/identity", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-not-for-production";
    process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
    process.env.SENTINEL_ADAPTER = "fake";
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("answers a reset request with the same bytes for Staff, a Collector and an unknown address", async () => {
    await register(app, "card-reset-staff@example.com");
    await grantStaffAccess("card-reset-staff@example.com");
    await register(app, "card-reset-collector@example.com");

    const answers = [];
    for (const [index, email] of [
      "card-reset-staff@example.com",
      "card-reset-collector@example.com",
      "card-reset-nobody@example.com",
    ].entries()) {
      answers.push(
        await app.inject({
          method: "POST",
          url: "/v1/identity/password-reset",
          payload: { email },
          remoteAddress: `203.52.0.${index + 1}`,
        }),
      );
    }

    const [staff, collector, unknown] = answers;
    expect(staff?.statusCode).toBe(200);
    expect(collector?.statusCode).toBe(staff?.statusCode);
    expect(unknown?.statusCode).toBe(staff?.statusCode);
    expect(staff?.body).toBe('{"accepted":true}');
    expect(collector?.body).toBe(staff?.body);
    expect(unknown?.body).toBe(staff?.body);
    expect(unknown?.headers["content-type"]).toBe(staff?.headers["content-type"]);
    expect(unknown?.headers["content-length"]).toBe(staff?.headers["content-length"]);
  });

  it("signs a Collector in as role user, and the session Admin refuses can be ended", async () => {
    await register(app, "card-collector@example.com");

    const login = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email: "card-collector@example.com", password: "password123" },
      remoteAddress: "203.52.1.1",
    });
    expect(login.statusCode).toBe(200);
    const session = identitySessionSchema.parse(JSON.parse(login.body));
    expect(session.user.role).toBe("user");

    const bearer = { authorization: `Bearer ${session.accessToken}` };
    const logout = await app.inject({
      method: "POST",
      url: "/v1/identity/logout",
      headers: bearer,
    });
    expect(logout.statusCode).toBeLessThan(300);

    const me = await app.inject({ method: "GET", url: "/v1/identity/me", headers: bearer });
    expect(me.statusCode).toBe(401);
  });
});
