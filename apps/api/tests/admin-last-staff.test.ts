import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { identitySessionSchema } from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { waitForBlockedQueries } from "./helpers/blocked-queries.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

type Staff = { id: string; token: string };

describe("The last Staff account cannot be demoted", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let first: Staff;
  let second: Staff;
  let collectorId: string;

  async function register(email: string): Promise<Staff> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, token: session.accessToken };
  }

  function setRole(actor: Staff, targetId: string, role: "admin" | "user") {
    return app.inject({
      method: "PATCH",
      url: `/v1/admin/collectors/${targetId}/role`,
      headers: { authorization: `Bearer ${actor.token}` },
      payload: { role },
    });
  }

  async function adminIds() {
    const rows = await db.select({ id: user.id }).from(user).where(eq(user.role, "admin"));
    return rows.map((row) => row.id);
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
    first = await register("last-staff-1@example.com");
    second = await register("last-staff-2@example.com");
    collectorId = (await register("last-staff-collector@example.com")).id;
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  beforeEach(async () => {
    await db.update(user).set({ role: "user" });
    await db.update(user).set({ role: "admin" }).where(eq(user.id, first.id));
    await db.update(user).set({ role: "admin" }).where(eq(user.id, second.id));
  });

  it("leaves one when the last two demote each other at the same moment", async () => {
    const gate = await pool.connect();
    try {
      await gate.query("BEGIN");
      await gate.query("SELECT id FROM \"user\" WHERE role = 'admin' FOR UPDATE");
      const running = Promise.all([
        setRole(first, second.id, "user"),
        setRole(second, first.id, "user"),
      ]);
      await waitForBlockedQueries(pool, 2);
      await gate.query("COMMIT");

      const responses = await running;
      expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 409]);
      const refused = responses.find((response) => response.statusCode === 409);
      expect(JSON.parse(refused?.body ?? "{}").code).toBe("LAST_ADMIN_DEMOTE");
      expect(await adminIds()).toHaveLength(1);
    } finally {
      gate.release();
    }
  });

  it("refuses a self-demote, and demotes and promotes another User", async () => {
    const self = await setRole(first, first.id, "user");
    expect(self.statusCode).toBe(409);
    expect(JSON.parse(self.body).code).toBe("SELF_DEMOTE");

    const promoted = await setRole(first, collectorId, "admin");
    expect(promoted.statusCode).toBe(200);
    expect(JSON.parse(promoted.body)).toMatchObject({ role: "admin", adminCount: 3 });

    const demoted = await setRole(first, second.id, "user");
    expect(demoted.statusCode).toBe(200);
    expect(JSON.parse(demoted.body)).toMatchObject({ role: "user", adminCount: 2 });
    expect((await adminIds()).sort()).toEqual([first.id, collectorId].sort());
  });

  it("answers 404 for a User that does not exist", async () => {
    const response = await setRole(first, crypto.randomUUID(), "user");
    expect(response.statusCode).toBe(404);
  });
});
