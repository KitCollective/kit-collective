import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { grantCompErrorSchema, identitySessionSchema } from "@kit/api-contract";
import { createDb, entitlement, resetDatabase, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { waitForBlockedQueries } from "./helpers/blocked-queries.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const DAY_MS = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

describe("Comp never overwrites a paid plan", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let adminToken: string;
  let counter = 0;

  async function register(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  async function collector(row?: {
    source: "iap_apple" | "iap_google" | "trial" | "comp";
    expires: Date | null;
    trialUsed?: boolean;
  }) {
    counter += 1;
    const session = await register(`comp-guard-${counter}@example.com`);
    if (row) {
      await db.insert(entitlement).values({ userId: session.user.id, ...row });
    }
    return session.user.id;
  }

  function grant(userId: string, expires: Date) {
    return app.inject({
      method: "PATCH",
      url: `/v1/admin/collectors/${userId}/entitlement/comp`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { expires: expires.toISOString() },
    });
  }

  async function stored(userId: string) {
    const [row] = await db.select().from(entitlement).where(eq(entitlement.userId, userId));
    return row;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    ({ db, pool } = createDb(DATABASE_URL));
    const staff = await register("comp-guard-staff@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.user.id));
    adminToken = staff.accessToken;
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  it.each([
    ["iap_apple", inDays(20)],
    ["iap_google", inDays(20)],
    ["iap_apple", null],
  ] as const)("refuses a Collector with a live %s Entitlement (%s)", async (source, expires) => {
    const userId = await collector({ source, expires });

    const response = await grant(userId, inDays(60));

    expect(response.statusCode).toBe(409);
    const { code, message } = JSON.parse(response.body);
    expect(grantCompErrorSchema.parse({ code, message }).code).toBe("STORE_ENTITLEMENT_LIVE");
    expect(await stored(userId)).toMatchObject({ source, expires });
  });

  it.each([
    ["an expired store Entitlement", { source: "iap_apple", expires: inDays(-1) }],
    ["a trial", { source: "trial", expires: inDays(3), trialUsed: true }],
    ["an earlier comp", { source: "comp", expires: inDays(3) }],
    ["no Entitlement", undefined],
  ] as const)("grants over %s", async (_name, row) => {
    const userId = await collector(row);
    const expires = inDays(60);

    const response = await grant(userId, expires);

    expect(response.statusCode).toBe(200);
    expect(await stored(userId)).toMatchObject({
      source: "comp",
      expires,
      trialUsed: row && "trialUsed" in row ? row.trialUsed : false,
    });
  });

  it("refuses an expires in the past and changes nothing", async () => {
    const before = { source: "trial" as const, expires: inDays(3) };
    const withTrial = await collector(before);
    const withNothing = await collector();

    expect((await grant(withTrial, inDays(-1))).statusCode).toBe(400);
    expect((await grant(withNothing, inDays(-1))).statusCode).toBe(400);

    expect(await stored(withTrial)).toMatchObject(before);
    expect(await stored(withNothing)).toBeUndefined();
  });

  it("does not overwrite a store purchase that commits while the grant runs", async () => {
    const userId = await collector({ source: "trial", expires: inDays(3) });
    const purchase = await pool.connect();
    try {
      await purchase.query("BEGIN");
      await purchase.query("UPDATE entitlement SET source = 'iap_apple' WHERE user_id = $1", [
        userId,
      ]);
      const running = grant(userId, inDays(60)).then((response) => response);
      await waitForBlockedQueries(pool, 1);
      await purchase.query("COMMIT");

      expect((await running).statusCode).toBe(409);
      expect((await stored(userId))?.source).toBe("iap_apple");
    } finally {
      purchase.release();
    }
  });
});
