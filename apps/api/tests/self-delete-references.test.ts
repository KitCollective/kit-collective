import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { identitySessionSchema } from "@kit/api-contract";
import { createDb, entitlement, resetDatabase, wishlistEntry } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

type Account = { id: string; email: string; token: string };

/**
 * A Collector can delete their account whatever they did in the app. Rows that only belong to
 * them go with them; a report stays for Staff, without the deleted Collector's account behind it.
 */
describe("Deleting an account that reported, blocked, wished or paid", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let counter = 0;
  let a: Account;
  let b: Account;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  const deleteSelf = (as: Account) =>
    app.inject({
      method: "DELETE",
      url: "/v1/identity/me",
      headers: { authorization: `Bearer ${as.token}` },
    });

  async function report(from: Account, about: Account, reason: string) {
    const response = await app.inject({
      method: "POST",
      url: `/v1/moderation/peers/${about.id}/report`,
      headers: { authorization: `Bearer ${from.token}` },
      payload: { reason },
    });
    expect(response.statusCode).toBe(201);
  }

  async function block(from: Account, about: Account) {
    const response = await app.inject({
      method: "POST",
      url: `/v1/moderation/peers/${about.id}/block`,
      headers: { authorization: `Bearer ${from.token}` },
    });
    expect(response.statusCode).toBe(201);
  }

  async function count(table: string, column: string, id: string): Promise<number> {
    const { rows } = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table} WHERE ${column} = $1`,
      [id],
    );
    return rows[0]?.n ?? 0;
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
  });

  beforeEach(async () => {
    counter += 1;
    a = await register(`delete-ref-a-${counter}@example.com`);
    b = await register(`delete-ref-b-${counter}@example.com`);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("keeps a report the deleted Collector filed, with their id and no account", async () => {
    await report(a, b, "Selling fakes");

    expect((await deleteSelf(a)).statusCode).toBe(204);

    const { rows } = await pool.query(
      "SELECT reporter_id, peer_id, reason FROM moderation_report WHERE peer_id = $1",
      [b.id],
    );
    expect(rows).toEqual([{ reporter_id: a.id, peer_id: b.id, reason: "Selling fakes" }]);
    expect(await count('"user"', "id", a.id)).toBe(0);
  });

  it("keeps a report about the deleted Collector", async () => {
    await report(b, a, "Rude");

    expect((await deleteSelf(a)).statusCode).toBe(204);

    expect(await count("moderation_report", "peer_id", a.id)).toBe(1);
  });

  it.each(["blocker", "blocked"] as const)(
    "removes the block when the deleted Collector is the %s",
    async (side) => {
      if (side === "blocker") {
        await block(a, b);
      } else {
        await block(b, a);
      }

      expect((await deleteSelf(a)).statusCode).toBe(204);

      expect(await count("moderation_block", "blocker_id", a.id)).toBe(0);
      expect(await count("moderation_block", "blocked_id", a.id)).toBe(0);
      expect(
        await count("moderation_block", side === "blocker" ? "blocked_id" : "blocker_id", b.id),
      ).toBe(0);
    },
  );

  it("removes the deleted Collector's wishes", async () => {
    await db.insert(wishlistEntry).values([{ userId: a.id }, { userId: b.id }]);

    expect((await deleteSelf(a)).statusCode).toBe(204);

    expect(await count("wishlist_entry", "user_id", a.id)).toBe(0);
    expect(await count("wishlist_entry", "user_id", b.id)).toBe(1);
  });

  it("removes the deleted Collector's entitlement row", async () => {
    await db.insert(entitlement).values([{ userId: a.id }, { userId: b.id }]);

    expect((await deleteSelf(a)).statusCode).toBe(204);

    expect(await count("entitlement", "user_id", a.id)).toBe(0);
    expect(await count("entitlement", "user_id", b.id)).toBe(1);
  });

  it("deletes a Collector who did all of it, and the other Collector keeps working", async () => {
    await report(a, b, "One");
    await report(b, a, "Two");
    await block(a, b);
    await db.insert(wishlistEntry).values({ userId: a.id });
    await db.insert(entitlement).values({ userId: a.id });

    expect((await deleteSelf(a)).statusCode).toBe(204);

    const me = await app.inject({
      method: "GET",
      url: "/v1/identity/me",
      headers: { authorization: `Bearer ${b.token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(await count("moderation_report", "reporter_id", b.id)).toBe(1);
  });
});
