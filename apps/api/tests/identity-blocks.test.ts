import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { identityBlockedCollectorsSchema, identitySessionSchema } from "@kit/api-contract";
import { createDb, resetDatabase } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { clearAuthThrottleHits } from "./helpers/auth-throttle.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

describe("Identity /v1 blocked collectors and log out everywhere", () => {
  let app: NestFastifyApplication;
  let helperDb: ReturnType<typeof createDb>;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-not-for-production";
    process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    helperDb = createDb(DATABASE_URL);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await helperDb.pool.end();
    await app.close();
  });

  beforeEach(async () => {
    await clearAuthThrottleHits();
  });

  async function register(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  async function login(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  function call(method: "GET" | "POST" | "DELETE", url: string, token: string | null) {
    return app.inject({
      method,
      url,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  const block = (token: string, peerId: string) =>
    call("POST", `/v1/moderation/peers/${peerId}/block`, token);

  async function blockedBy(token: string) {
    const response = await call("GET", "/v1/identity/blocks", token);
    expect(response.statusCode).toBe(200);
    return identityBlockedCollectorsSchema.parse(JSON.parse(response.body)).collectors;
  }

  it("lists the Collectors the caller blocked and nobody else's", async () => {
    const alice = await register("blocks-alice@example.com");
    const bob = await register("blocks-bob@example.com");
    const carol = await register("blocks-carol@example.com");
    await block(alice.accessToken, bob.user.id);
    await block(carol.accessToken, alice.user.id);

    const list = await blockedBy(alice.accessToken);

    expect(list.map((entry) => entry.collectorId)).toEqual([bob.user.id]);
    expect(list[0]?.handle).toBeTruthy();
    // Bob is blocked but has blocked nobody.
    expect(await blockedBy(bob.accessToken)).toEqual([]);
  });

  it("lifts the caller's block and leaves the other direction in place", async () => {
    const alice = await register("lift-alice@example.com");
    const bob = await register("lift-bob@example.com");
    await block(alice.accessToken, bob.user.id);
    await block(bob.accessToken, alice.user.id);

    const lifted = await call("DELETE", `/v1/identity/blocks/${bob.user.id}`, alice.accessToken);

    expect(lifted.statusCode).toBe(204);
    expect(await blockedBy(alice.accessToken)).toEqual([]);
    expect(await blockedBy(bob.accessToken)).toHaveLength(1);
  });

  it("treats lifting a block that is not there as done", async () => {
    const alice = await register("none-alice@example.com");
    const bob = await register("none-bob@example.com");

    const response = await call("DELETE", `/v1/identity/blocks/${bob.user.id}`, alice.accessToken);

    expect(response.statusCode).toBe(204);
  });

  it("answers 400 on a collector id that is not an id", async () => {
    const alice = await register("bad-alice@example.com");

    const response = await call("DELETE", "/v1/identity/blocks/not-an-id", alice.accessToken);

    expect(response.statusCode).toBe(400);
  });

  it("answers 401 without a session", async () => {
    const someone = "550e8400-e29b-41d4-a716-446655440000";
    expect((await call("GET", "/v1/identity/blocks", null)).statusCode).toBe(401);
    expect((await call("DELETE", `/v1/identity/blocks/${someone}`, null)).statusCode).toBe(401);
  });

  it("revokes every session of the caller, and no one else's, on log out everywhere", async () => {
    const phone = await register("everywhere@example.com");
    const tablet = await login("everywhere@example.com");
    const other = await register("bystander@example.com");

    const response = await call("POST", "/v1/identity/sessions/revoke-all", phone.accessToken);

    expect(response.statusCode).toBe(204);
    expect((await call("GET", "/v1/identity/me", phone.accessToken)).statusCode).toBe(401);
    expect((await call("GET", "/v1/identity/me", tablet.accessToken)).statusCode).toBe(401);
    expect((await call("GET", "/v1/identity/me", other.accessToken)).statusCode).toBe(200);
  });
});
