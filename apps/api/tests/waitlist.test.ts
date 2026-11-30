import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, resetDatabase, waitlistSignup } from "@kit/db";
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

describe("POST /v1/waitlist", () => {
  let app: NestFastifyApplication;
  let handle: ReturnType<typeof createDb>;
  let nextIp = 1;

  // Each test signs up from its own address so the per-IP cap only bites where it is tested.
  const signUp = (payload: unknown, ip = `10.0.0.${nextIp}`) =>
    app.inject({
      method: "POST",
      url: "/v1/waitlist",
      payload: JSON.stringify(payload),
      headers: { "content-type": "application/json" },
      remoteAddress: ip,
    });

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.WAITLIST_SIGNUP_CAP = "3";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    handle = createDb(DATABASE_URL);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  beforeEach(async () => {
    nextIp += 1;
    await handle.db.delete(waitlistSignup);
  });

  afterAll(async () => {
    await app.close();
    await handle.pool.end();
    delete process.env.WAITLIST_SIGNUP_CAP;
  });

  it("stores the e-mail in lower case with where it came from", async () => {
    const response = await signUp({ email: "  Samler@Example.COM ", source: "hero" });

    expect(response.statusCode).toBe(204);
    const rows = await handle.db.select().from(waitlistSignup);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: "samler@example.com", source: "hero" });
  });

  it("answers the same way for an e-mail that is already on the list", async () => {
    await signUp({ email: "samler@example.com", source: "hero" });
    const again = await signUp({ email: "SAMLER@example.com", source: "closing" });

    expect(again.statusCode).toBe(204);
    const rows = await handle.db.select().from(waitlistSignup);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.source).toBe("hero");
  });

  it("rejects an e-mail that is not one", async () => {
    const response = await signUp({ email: "samler", source: "hero" });

    expect(response.statusCode).toBe(400);
    expect(await handle.db.select().from(waitlistSignup)).toHaveLength(0);
  });

  it("rejects an unknown source", async () => {
    const response = await signUp({ email: "samler@example.com", source: "<script>" });

    expect(response.statusCode).toBe(400);
  });

  it("stops one address after the cap", async () => {
    const ip = "10.9.9.9";
    const statuses = [];
    for (let i = 0; i < 4; i += 1) {
      statuses.push(
        (await signUp({ email: `samler${i}@example.com`, source: "hero" }, ip)).statusCode,
      );
    }

    expect(statuses).toEqual([204, 204, 204, 429]);
    expect(await handle.db.select().from(waitlistSignup)).toHaveLength(3);
  });
});
