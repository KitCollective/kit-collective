import "reflect-metadata";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminAuthEventsSchema,
  authEventsSchema,
  authSecurityDetectionsSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { authEvent, authSecurityDetection, createDb, resetDatabase, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { LiveSentinelAdapter } from "../dist/identity/live-sentinel.adapter.js";
import { SENTINEL } from "../dist/identity/sentinel.token.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const EVENTS = 120;
const DETECTIONS = 120;
const STAMP = new Date("2026-01-01T00:00:00.000Z");
const GONE_USER = "550e8400-e29b-41d4-a716-446655440099";

type SentinelAnswer = { status: number; body: string };

const detected = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  kind: "credential_stuffing",
  summary: `Summary ${id}`,
  userId: null,
  detectedAt: "2026-09-01T12:00:00.000Z",
  ...over,
});

const answerWith = (detections: unknown[]): SentinelAnswer => ({
  status: 200,
  body: JSON.stringify({ detections }),
});

describe("Admin auth ops page, and reading Auth security does not write", () => {
  let app: NestFastifyApplication;
  let connection: ReturnType<typeof createDb>;
  let sentinel: Server;
  let sentinelRequests = 0;
  let sentinelAnswer: SentinelAnswer = answerWith([]);
  let staffToken: string;
  let collector: { id: string; token: string };
  const previousEnv = {
    key: process.env.BETTER_AUTH_API_KEY,
    url: process.env.BETTER_AUTH_SENTINEL_URL,
  };

  async function register(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  const call = (method: "GET" | "POST", url: string, token: string | null = staffToken) =>
    app.inject({
      method,
      url: `/v1${url}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  async function read<T>(url: string, schema: { parse: (body: unknown) => T }): Promise<T> {
    const response = await call("GET", url);
    expect(response.statusCode, response.body).toBe(200);
    return schema.parse(JSON.parse(response.body));
  }

  const refresh = (token: string | null = staffToken) =>
    call("POST", "/admin/auth/security/refresh", token);

  const stored = () =>
    connection.db
      .select()
      .from(authSecurityDetection)
      .orderBy(asc(authSecurityDetection.sentinelId));

  const storedOne = async (sentinelId: string) =>
    (await stored()).find((row) => row.sentinelId === sentinelId);

  async function countEvents(): Promise<number> {
    return (await connection.db.select({ id: authEvent.id }).from(authEvent)).length;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);

    sentinel = createServer((_request, response) => {
      sentinelRequests += 1;
      response.writeHead(sentinelAnswer.status, { "content-type": "application/json" });
      response.end(sentinelAnswer.body);
    });
    await new Promise<void>((resolve) => sentinel.listen(0, "127.0.0.1", resolve));
    const address = sentinel.address();
    if (address === null || typeof address === "string") {
      throw new Error("The Sentinel stub has no port");
    }
    process.env.BETTER_AUTH_SENTINEL_URL = `http://127.0.0.1:${address.port}`;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SENTINEL)
      .useValue(new LiveSentinelAdapter())
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    connection = createDb(DATABASE_URL);
    const staff = await register("auth-paging-staff@example.com");
    await connection.db.update(user).set({ role: "admin" }).where(eq(user.id, staff.user.id));
    staffToken = staff.accessToken;
    const registered = await register("auth-paging-collector@example.com");
    collector = { id: registered.user.id, token: registered.accessToken };

    // One shared timestamp: the order must not depend on the time alone.
    await connection.db.insert(authEvent).values(
      Array.from({ length: EVENTS }, () => ({
        kind: "login" as const,
        userId: collector.id,
        createdAt: STAMP,
      })),
    );
  });

  beforeEach(async () => {
    process.env.BETTER_AUTH_API_KEY = "test-sentinel-key";
    sentinelAnswer = answerWith([]);
    await connection.db.delete(authSecurityDetection);
    await connection.db.insert(authSecurityDetection).values(
      Array.from({ length: DETECTIONS }, (_, index) => ({
        sentinelId: `stored-${index}`,
        kind: "bot",
        summary: `Stored ${index}`,
        detectedAt: STAMP,
        updatedAt: STAMP,
      })),
    );
    sentinelRequests = 0;
  });

  afterAll(async () => {
    for (const [name, value] of [
      ["BETTER_AUTH_API_KEY", previousEnv.key],
      ["BETTER_AUTH_SENTINEL_URL", previousEnv.url],
    ] as const) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    await connection.pool.end();
    await app.close();
    await new Promise((resolve) => sentinel.close(resolve));
  });

  type PagedList = { total: number; rows: { id: string }[] };
  const lists: {
    name: string;
    url: string;
    schema: { parse: (body: unknown) => PagedList };
    total: () => Promise<number>;
  }[] = [
    {
      name: "all Auth events",
      url: "/admin/auth/events",
      schema: adminAuthEventsSchema,
      total: countEvents,
    },
    {
      name: "Auth security detections",
      url: "/admin/auth/security",
      schema: authSecurityDetectionsSchema,
      total: async () => DETECTIONS,
    },
  ];

  describe.each(lists)("$name", ({ url, schema, total }) => {
    it("answers 50 rows by default and the true total", async () => {
      const body = await read(url, schema);
      expect(body.rows).toHaveLength(50);
      expect(body.total).toBe(await total());
    });

    it("walks every row exactly once, also when rows share a timestamp", async () => {
      const expected = await total();
      const seen: string[] = [];
      for (let offset = 0; offset < expected; offset += 40) {
        const body = await read(`${url}?limit=40&offset=${offset}`, schema);
        seen.push(...body.rows.map((row) => row.id));
      }
      expect(seen).toHaveLength(expected);
      expect(new Set(seen).size).toBe(expected);
      // The rows that share a timestamp are the oldest: the id alone decides their order.
      const tied = seen.slice(-120);
      expect(tied).toEqual([...tied].sort().reverse());
    });

    it("keeps the total on a page past the end", async () => {
      const past = await read(`${url}?offset=5000`, schema);
      expect({ total: past.total, rows: past.rows }).toEqual({ total: await total(), rows: [] });
    });

    it.each([
      "limit=0",
      "limit=101",
      "limit=abc",
      "limit=10&limit=20",
      "offset=-1",
      "offset=1.5",
      "offset=99999999999999999999",
    ])("rejects %s", async (query) => {
      expect((await call("GET", `${url}?${query}`)).statusCode).toBe(400);
    });
  });

  it("shows the newest Auth event first", async () => {
    await connection.db.insert(authEvent).values({
      kind: "lockout",
      createdAt: new Date("2099-01-01T00:00:00.000Z"),
    });
    const body = await read("/admin/auth/events?limit=1", adminAuthEventsSchema);
    expect(body.rows.map((row) => row.kind)).toEqual(["lockout"]);
  });

  it("leaves the Collector's own Auth events whole and in their own shape", async () => {
    const response = await call("GET", "/identity/auth-events?limit=1", collector.token);
    expect(response.statusCode).toBe(200);
    const { events } = authEventsSchema.parse(JSON.parse(response.body));
    expect(events.length).toBeGreaterThanOrEqual(EVENTS);
  });

  it("reads detections without a write and without calling Sentinel", async () => {
    sentinelAnswer = answerWith([detected("new-1"), detected("stored-0", { kind: "changed" })]);
    const before = await stored();

    await read("/admin/auth/security", authSecurityDetectionsSchema);

    expect(sentinelRequests).toBe(0);
    expect(await stored()).toEqual(before);
  });

  it("refreshes: new detections are stored, known ones updated, none doubled", async () => {
    sentinelAnswer = answerWith([
      detected("new-1", { userId: collector.id }),
      detected("stored-0", { kind: "impossible_travel" }),
    ]);

    expect((await refresh()).statusCode).toBe(204);
    expect((await refresh()).statusCode).toBe(204);

    expect(sentinelRequests).toBe(2);
    expect(await stored()).toHaveLength(DETECTIONS + 1);
    expect((await storedOne("new-1"))?.userId).toBe(collector.id);
    expect((await storedOne("stored-0"))?.kind).toBe("impossible_travel");

    const body = await read("/admin/auth/security?limit=2", authSecurityDetectionsSchema);
    expect(body.total).toBe(DETECTIONS + 1);
    expect(body.rows.map((row) => row.summary).sort()).toEqual([
      "Summary new-1",
      "Summary stored-0",
    ]);
  });

  it.each([
    ["a user that no longer exists", GONE_USER],
    ["something that is not a user id", "usr_123"],
  ])("stores a detection that names %s, without the user", async (_name, userId) => {
    sentinelAnswer = answerWith([detected("gone", { userId }), detected("after")]);

    expect((await refresh()).statusCode).toBe(204);

    expect(await storedOne("gone")).toMatchObject({ userId: null, summary: "Summary gone" });
    expect(await storedOne("after")).toBeDefined();
  });

  it("keeps Sentinel's severity when it is one Admin knows, and none otherwise", async () => {
    sentinelAnswer = answerWith([
      detected("rated", { severity: "HIGH" }),
      detected("odd", { severity: "critical" }),
      detected("unrated"),
    ]);
    expect((await refresh()).statusCode).toBe(204);
    expect((await storedOne("rated"))?.severity).toBe("high");
    expect((await storedOne("odd"))?.severity).toBeNull();
    expect((await storedOne("unrated"))?.severity).toBeNull();
  });

  it("takes a bare list from Sentinel too", async () => {
    sentinelAnswer = { status: 200, body: JSON.stringify([detected("bare")]) };
    expect((await refresh()).statusCode).toBe(204);
    expect(await storedOne("bare")).toBeDefined();
  });

  it("stores all of a refresh or none of it", async () => {
    // Postgres does not take a NUL byte in text.
    sentinelAnswer = answerWith([detected("first"), detected("bad", { kind: "a\u0000b" })]);

    expect((await refresh()).statusCode).toBe(500);

    expect(await storedOne("first")).toBeUndefined();
  });

  it.each<[string, SentinelAnswer, string]>([
    ["answers 500", { status: 500, body: "[]" }, "Sentinel answered 500."],
    ["refuses the key", { status: 401, body: "[]" }, "Sentinel answered 401."],
    [
      "answers something that is not JSON",
      { status: 200, body: "<html>" },
      "Sentinel could not be read.",
    ],
    [
      "answers JSON without detections",
      { status: 200, body: '{"error":"moved"}' },
      "Sentinel answered without detections.",
    ],
  ])(
    "says the refresh failed when Sentinel %s, and the list stays",
    async (_name, answer, message) => {
      sentinelAnswer = answer;

      const response = await refresh();

      expect(response.statusCode).toBe(502);
      expect(JSON.parse(response.body).message).toBe(message);
      const body = await read("/admin/auth/security", authSecurityDetectionsSchema);
      expect(body.total).toBe(DETECTIONS);
    },
  );

  it("says so when Sentinel is not connected", async () => {
    delete process.env.BETTER_AUTH_API_KEY;

    const response = await refresh();

    expect(response.statusCode).toBe(502);
    expect(JSON.parse(response.body).message).toBe("Sentinel is not connected.");
    expect(sentinelRequests).toBe(0);
  });

  it("refuses the refresh without a session and for a Collector", async () => {
    expect((await refresh(null)).statusCode).toBe(401);
    expect((await refresh(collector.token)).statusCode).toBe(403);
    expect(sentinelRequests).toBe(0);
  });
});
