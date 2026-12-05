import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminAuthEventsSchema,
  authSecurityDetectionsSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  authEvent,
  authSecurityDetection,
  createDb,
  resetDatabase,
  staffAudit,
  user,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import type { SentinelDetection } from "../dist/identity/sentinel.adapter.js";
import { SENTINEL } from "../dist/identity/sentinel.token.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";
type Account = { id: string; token: string };

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Safari/605.1.15";

/** The Security place: Sign-ins and Detections on the shared data table (ticket 49). */
describe("Admin Security: Sign-ins and Detections", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let anna: Account;
  let bo: Account;
  let pulled: SentinelDetection[] = [];
  const detectionIds: Record<string, string> = {};

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    expect(response.statusCode, response.body).toBe(201);
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, token: session.accessToken };
  }

  const call = (
    method: "GET" | "POST",
    url: string,
    who: Account | null,
    payload?: { reason: unknown },
  ) =>
    app.inject({
      method,
      url: `/v1${url}`,
      headers: who ? { authorization: `Bearer ${who.token}` } : {},
      payload,
    });

  async function signIns(query = "") {
    const response = await call("GET", `/admin/auth/events${query}`, staff);
    expect(response.statusCode, response.body).toBe(200);
    return { body: response.body, list: adminAuthEventsSchema.parse(JSON.parse(response.body)) };
  }

  async function detections(query = "") {
    const response = await call("GET", `/admin/auth/security${query}`, staff);
    expect(response.statusCode, response.body).toBe(200);
    return authSecurityDetectionsSchema.parse(JSON.parse(response.body));
  }

  const review = (id: string, reason: unknown = "Checked with the Collector", who = staff) =>
    call("POST", `/admin/auth/security/${id}/review`, who, { reason });

  /** Review records on this test's detections: the audit log is append-only and keeps the rest. */
  const reviewRecords = () =>
    db
      .select()
      .from(staffAudit)
      .where(
        and(
          eq(staffAudit.action, "auth_detection.reviewed"),
          inArray(staffAudit.targetId, Object.values(detectionIds)),
        ),
      );

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SENTINEL)
      .useValue({ listDetections: async () => pulled })
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("security-staff@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    anna = await register("anna@example.com");
    bo = await register("bo@example.com");
    await db.update(user).set({ handle: "anna_kits" }).where(eq(user.id, anna.id));
    await db.update(user).set({ handle: "bo_shirts" }).where(eq(user.id, bo.id));

    // Only these Auth events, oldest first.
    await db.delete(authEvent);
    await db.insert(authEvent).values([
      {
        kind: "login",
        userId: anna.id,
        provider: "google",
        ipAddress: "203.0.113.42",
        userAgent: IPHONE,
        createdAt: new Date("2026-11-01T10:00:00Z"),
      },
      {
        kind: "failure",
        userId: anna.id,
        ipAddress: "2001:db8:85a3:1:2:3:4:5",
        userAgent: MAC,
        createdAt: new Date("2026-11-02T10:00:00Z"),
      },
      { kind: "login", userId: bo.id, createdAt: new Date("2026-11-03T10:00:00Z") },
      {
        kind: "lockout",
        ipAddress: "::ffff:198.51.100.7",
        userAgent: "okhttp/4.12.0",
        createdAt: new Date("2026-11-04T10:00:00Z"),
      },
    ]);
  });

  beforeEach(async () => {
    pulled = [];
    await db.delete(authSecurityDetection);
    const rows = await db
      .insert(authSecurityDetection)
      .values([
        {
          sentinelId: "stuffing",
          kind: "credential_stuffing",
          summary: "Credential stuffing from one network",
          severity: "high",
          userId: anna.id,
          detectedAt: new Date("2026-11-05T10:00:00Z"),
        },
        {
          sentinelId: "travel",
          kind: "impossible_travel",
          summary: "Sign-in from two countries in an hour",
          severity: "medium",
          userId: bo.id,
          detectedAt: new Date("2026-11-06T10:00:00Z"),
        },
        {
          sentinelId: "bot",
          kind: "bot",
          summary: "Automated sign-up",
          severity: "low",
          detectedAt: new Date("2026-11-07T10:00:00Z"),
        },
        {
          sentinelId: "unrated",
          kind: "unknown_device",
          summary: "New device",
          userId: anna.id,
          reviewedAt: new Date("2026-11-09T10:00:00Z"),
          reviewedBy: staff.id,
          detectedAt: new Date("2026-11-08T10:00:00Z"),
        },
      ])
      .returning({ id: authSecurityDetection.id, sentinelId: authSecurityDetection.sentinelId });
    for (const row of rows) {
      detectionIds[row.sentinelId] = row.id;
    }
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  describe("Sign-ins", () => {
    it("shows who, event, method, device and a masked address, newest first", async () => {
      const { body, list } = await signIns();
      expect(list.total).toBe(4);
      expect(list.unfilteredTotal).toBe(4);
      expect(
        list.rows.map((row) => [row.kind, row.user?.handle ?? null, row.provider, row.device]),
      ).toEqual([
        ["lockout", null, null, "Android"],
        ["login", "bo_shirts", null, null],
        ["failure", "anna_kits", null, "Mac"],
        ["login", "anna_kits", "google", "iPhone"],
      ]);
      expect(list.rows.map((row) => row.address)).toEqual([
        "198.51.100.x",
        null,
        "2001:db8:85a3::x",
        "203.0.113.x",
      ]);
      expect(list.rows[3]?.user).toEqual({
        id: anna.id,
        handle: "anna_kits",
        email: "anna@example.com",
      });
      // The full address never leaves the API.
      for (const hidden of ["203.0.113.42", "2001:db8:85a3:1", "198.51.100.7"]) {
        expect(body).not.toContain(hidden);
      }
    });

    it("counts each filter's values under the search and the other filter", async () => {
      const { list } = await signIns();
      expect(list.facets).toEqual({
        event: [
          { value: "failure", count: 1 },
          { value: "lockout", count: 1 },
          { value: "login", count: 2 },
        ],
        method: [
          { value: "google", count: 1 },
          { value: "none", count: 3 },
        ],
      });

      const filtered = (await signIns("?method=none")).list;
      expect(filtered.total).toBe(3);
      expect(filtered.facets.event).toEqual([
        { value: "failure", count: 1 },
        { value: "lockout", count: 1 },
        { value: "login", count: 1 },
      ]);
      // A filter's own counts ignore its own choice.
      expect(filtered.facets.method).toEqual(list.facets.method);
    });

    it("ORs values within a filter and ANDs the filters, with the search", async () => {
      const both = (await signIns("?event=login&event=lockout")).list;
      expect(both.rows.map((row) => row.kind)).toEqual(["lockout", "login", "login"]);

      const and = (await signIns("?event=login&method=google")).list;
      expect(and.rows.map((row) => row.provider)).toEqual(["google"]);
      expect(and.total).toBe(1);
      expect(and.unfilteredTotal).toBe(4);

      const searched = (await signIns("?q=ANNA")).list;
      expect(searched.rows.map((row) => row.user?.handle)).toEqual(["anna_kits", "anna_kits"]);
      expect(searched.facets.event).toEqual([
        { value: "failure", count: 1 },
        { value: "login", count: 1 },
      ]);
      expect((await signIns("?q=bo%40example")).list.total).toBe(1);
    });

    it("sorts by when and by who", async () => {
      const oldest = (await signIns("?sort=when&direction=asc")).list;
      expect(oldest.rows.map((row) => row.kind)).toEqual(["login", "failure", "login", "lockout"]);
      const byWho = (await signIns("?sort=who&direction=asc")).list;
      expect(byWho.rows.map((row) => row.user?.handle ?? null)).toEqual([
        "anna_kits",
        "anna_kits",
        "bo_shirts",
        null,
      ]);
    });

    it.each(["event=signup", "method=apple", "sort=address", "direction=up"])(
      "refuses %s",
      async (query) => {
        expect((await call("GET", `/admin/auth/events?${query}`, staff)).statusCode).toBe(400);
      },
    );
  });

  describe("Detections", () => {
    it("shows what, who, severity and state, newest first", async () => {
      const list = await detections();
      expect(list.total).toBe(4);
      expect(
        list.rows.map((row) => [row.kind, row.user?.handle ?? null, row.severity, row.state]),
      ).toEqual([
        ["unknown_device", "anna_kits", null, "reviewed"],
        ["bot", null, "low", "open"],
        ["impossible_travel", "bo_shirts", "medium", "open"],
        ["credential_stuffing", "anna_kits", "high", "open"],
      ]);
      expect(list.rows[0]?.reviewedAt).toBe("2026-11-09T10:00:00.000Z");
      expect(list.rows[1]?.reviewedAt).toBeNull();
    });

    it("filters by severity and state with counts, and searches what and who", async () => {
      const all = await detections();
      expect(all.facets).toEqual({
        severity: [
          { value: "high", count: 1 },
          { value: "medium", count: 1 },
          { value: "low", count: 1 },
          { value: "none", count: 1 },
        ],
        state: [
          { value: "open", count: 3 },
          { value: "reviewed", count: 1 },
        ],
      });

      const open = await detections("?state=open&severity=high&severity=none");
      expect(open.rows.map((row) => row.kind)).toEqual(["credential_stuffing"]);
      expect(open.unfilteredTotal).toBe(4);
      expect(open.facets.severity).toEqual([
        { value: "high", count: 1 },
        { value: "medium", count: 1 },
        { value: "low", count: 1 },
      ]);
      expect(open.facets.state).toEqual([
        { value: "open", count: 1 },
        { value: "reviewed", count: 1 },
      ]);

      expect((await detections("?q=TRAVEL")).rows.map((row) => row.kind)).toEqual([
        "impossible_travel",
      ]);
      expect((await detections("?q=two%20countries")).total).toBe(1);
      expect((await detections("?q=anna_kits")).total).toBe(2);
    });

    it("sorts by severity, the unrated ones last when the most severe comes first", async () => {
      const list = await detections("?sort=severity&direction=desc");
      expect(list.rows.map((row) => row.severity)).toEqual(["high", "medium", "low", null]);
      const asc = await detections("?sort=severity&direction=asc");
      expect(asc.rows.map((row) => row.severity)).toEqual([null, "low", "medium", "high"]);
    });

    it.each(["severity=critical", "state=closed", "sort=who"])("refuses %s", async (query) => {
      expect((await call("GET", `/admin/auth/security?${query}`, staff)).statusCode).toBe(400);
    });

    it("keeps Sentinel's severity on a refresh, and a review stays", async () => {
      pulled = [
        {
          sentinelId: "unrated",
          kind: "unknown_device",
          userId: anna.id,
          summary: "New device",
          severity: "high",
          detectedAt: new Date("2026-11-08T10:00:00Z"),
        },
        {
          sentinelId: "fresh",
          kind: "bot",
          userId: null,
          summary: "Another bot",
          severity: null,
          detectedAt: new Date("2026-11-10T10:00:00Z"),
        },
      ];
      expect((await call("POST", "/admin/auth/security/refresh", staff)).statusCode).toBe(204);
      const list = await detections();
      expect(list.rows.slice(0, 2).map((row) => [row.summary, row.severity, row.state])).toEqual([
        ["Another bot", null, "open"],
        ["New device", "high", "reviewed"],
      ]);
    });
  });

  describe("Mark reviewed", () => {
    it("closes an open detection and writes the audit record with the reason", async () => {
      const id = detectionIds.travel ?? "";
      const response = await review(id, "  Checked with the Collector  ");
      expect(response.statusCode, response.body).toBe(204);

      const row = (await detections("?q=travel")).rows[0];
      expect(row?.state).toBe("reviewed");
      expect(row?.reviewedAt).not.toBeNull();
      const [stored] = await db
        .select()
        .from(authSecurityDetection)
        .where(eq(authSecurityDetection.id, id));
      expect(stored?.reviewedBy).toBe(staff.id);

      const records = await reviewRecords();
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        actorId: staff.id,
        targetType: "auth_detection",
        targetId: id,
        before: { state: "open" },
        after: { state: "reviewed" },
        reason: "Checked with the Collector",
      });
    });

    it("refuses a detection that is already reviewed, with 409 and no second record", async () => {
      const id = detectionIds.bot ?? "";
      expect((await review(id)).statusCode).toBe(204);
      const again = await review(id);
      expect(again.statusCode).toBe(409);
      expect(JSON.parse(again.body).message).toBe("This detection is already reviewed.");
      expect(await reviewRecords()).toHaveLength(1);

      expect((await review(detectionIds.unrated ?? "")).statusCode).toBe(409);
      expect(await reviewRecords()).toHaveLength(1);
    });

    it("lets only one of two reviews at once through", async () => {
      const id = detectionIds.stuffing ?? "";
      const answers = await Promise.all([review(id), review(id)]);
      expect(answers.map((answer) => answer.statusCode).sort()).toEqual([204, 409]);
      expect(await reviewRecords()).toHaveLength(1);
    });

    it.each<[string, unknown]>([
      ["no reason", null],
      ["an empty reason", "   "],
      ["a reason over 500 characters", "x".repeat(501)],
    ])("refuses %s and changes nothing", async (_name, reason) => {
      expect((await review(detectionIds.travel ?? "", reason)).statusCode).toBe(400);
      expect((await detections("?state=open")).total).toBe(3);
      expect(await reviewRecords()).toHaveLength(0);
    });

    it("answers 404 for a detection that does not exist and 400 for a bad id", async () => {
      expect((await review("550e8400-e29b-41d4-a716-446655440099")).statusCode).toBe(404);
      expect((await review("not-an-id")).statusCode).toBe(400);
    });

    it("is for Staff only", async () => {
      const id = detectionIds.travel ?? "";
      expect((await review(id, "x", anna)).statusCode).toBe(403);
      expect(
        (await call("POST", `/admin/auth/security/${id}/review`, null, { reason: "x" })).statusCode,
      ).toBe(401);
      expect((await detections("?state=open")).total).toBe(3);
    });
  });
});
