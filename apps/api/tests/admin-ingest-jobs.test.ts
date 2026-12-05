import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminIngestBudgetSchema,
  adminIngestJobListSchema,
  adminStaffAuditListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import {
  canonicalRequestString,
  parseFkaUrl,
  signatureHeaderValue,
  upsertSourceUrl,
} from "@kit/ingest";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";
const SECRET = "test-ingest-hmac-secret";
const URLS = [
  "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-away-kit-343176/",
  "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-home-kit-78241/",
];

type Account = { id: string; token: string };

/** Staff reads the FKA ingest jobs and the budget in Admin (ticket 34). */
describe("Admin ingest jobs and budget", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let jobs: { queued: string; paused: string; completed: string };

  /** A request signed as the machine API's clients sign it. */
  function signed(method: "GET" | "POST", url: string, body?: unknown) {
    const payload = body === undefined ? "" : JSON.stringify(body);
    const timestamp = String(Math.floor(Date.now() / 1000));
    return {
      method,
      url,
      headers: {
        "x-kc-timestamp": timestamp,
        "x-kc-signature": signatureHeaderValue(
          SECRET,
          canonicalRequestString({ timestamp, method, pathWithQuery: url, body: payload }),
        ),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { payload }),
    };
  }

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

  /** A job made through the signed API, as an agent or script makes it. */
  async function createJob(url: string, key: string): Promise<string> {
    const request = signed("POST", "/v1/ingest/jobs", {
      scope: { kind: "url", url },
      mode: "fetch",
    });
    const response = await app.inject({
      ...request,
      headers: { ...request.headers, "idempotency-key": key },
    });
    expect(response.statusCode, response.body).toBe(201);
    const body: unknown = JSON.parse(response.body);
    if (typeof body !== "object" || body === null || !("id" in body)) {
      throw new Error(`No job id in ${response.body}`);
    }
    return String(body.id);
  }

  function get(url: string, who: Account | null = staff) {
    return app.inject({
      method: "GET",
      url,
      headers: who ? { authorization: `Bearer ${who.token}` } : {},
    });
  }

  async function list(query = "") {
    const response = await get(`/v1/admin/ingest/jobs${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestJobListSchema.parse(JSON.parse(response.body));
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.INGEST_HMAC_SECRET = SECRET;
    process.env.INGEST_MONTHLY_CREDIT_BUDGET = "3000";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));
    for (const url of URLS) {
      const facts = parseFkaUrl(url);
      if (!facts) throw new Error("fixture url");
      await upsertSourceUrl(pool, facts);
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      rawBody: true,
    });
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("ingest-staff@example.com");
    collector = await register("ingest-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));

    const completed = await createJob(URLS[0] ?? "", "job-completed");
    const paused = await createJob(URLS[1] ?? "", "job-paused");
    const queued = await createJob(URLS[0] ?? "", "job-queued");
    // Oldest to newest, with states a run leaves behind.
    await pool.query(
      `UPDATE ingest_job SET status = 'completed', credits_used = 2, max_credits = 10,
         started_at = now() - interval '3 hours', finished_at = now() - interval '2 hours',
         created_at = now() - interval '3 hours' WHERE id = $1`,
      [completed],
    );
    await pool.query("UPDATE ingest_job_item SET status = 'validated' WHERE job_id = $1", [
      completed,
    ]);
    await pool.query(
      `UPDATE ingest_job SET status = 'paused_blocked', status_reason = 'More than three 403s in a batch',
         created_at = now() - interval '2 hours' WHERE id = $1`,
      [paused],
    );
    await pool.query("UPDATE ingest_job SET created_at = now() - interval '1 hour' WHERE id = $1", [
      queued,
    ]);
    jobs = { queued, paused, completed };
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, and for a bad filter", async () => {
    for (const url of ["/v1/admin/ingest/jobs", "/v1/admin/ingest/budget"]) {
      expect((await get(url, null)).statusCode).toBe(401);
      expect((await get(url, collector)).statusCode).toBe(403);
    }
    expect((await get("/v1/admin/ingest/jobs?status=sleeping")).statusCode).toBe(400);
    expect((await get("/v1/admin/ingest/jobs?limit=0")).statusCode).toBe(400);
  });

  it("lists the jobs newest first, with scope, items by state, credits and who asked", async () => {
    const { rows, total } = await list();
    expect(total).toBe(3);
    expect(rows.map((row) => row.id)).toEqual([jobs.queued, jobs.paused, jobs.completed]);

    const [queued, paused, completed] = rows;
    expect(queued).toMatchObject({
      scope: { kind: "url", url: URLS[0] },
      mode: "fetch",
      status: "queued",
      statusReason: null,
      items: { pending: 1 },
      itemTotal: 1,
      requestedBy: "ingest-api",
    });
    expect(paused).toMatchObject({
      status: "paused_blocked",
      statusReason: "More than three 403s in a batch",
    });
    expect(completed).toMatchObject({
      status: "completed",
      items: { validated: 1 },
      creditsUsed: 2,
      maxCredits: 10,
      startedAt: expect.any(String),
      finishedAt: expect.any(String),
    });
  });

  it("pages and filters by status", async () => {
    const first = await list("?limit=1");
    expect(first.total).toBe(3);
    expect(first.rows.map((row) => row.id)).toEqual([jobs.queued]);
    expect((await list("?limit=1&offset=2")).rows.map((row) => row.id)).toEqual([jobs.completed]);

    const blocked = await list("?status=paused_blocked");
    expect(blocked.total).toBe(1);
    expect(blocked.rows.map((row) => row.id)).toEqual([jobs.paused]);
    expect((await list("?status=failed")).total).toBe(0);
  });

  it("counts every job and each status, whatever the status filter (ticket 47)", async () => {
    const statuses = [
      { value: "completed", count: 1 },
      { value: "paused_blocked", count: 1 },
      { value: "queued", count: 1 },
    ];
    const all = await list();
    expect(all.totalAll).toBe(3);
    expect(all.facets.status).toEqual(statuses);
    const blocked = await list("?status=paused_blocked");
    expect(blocked.total).toBe(1);
    expect(blocked.totalAll).toBe(3);
    expect(blocked.facets.status).toEqual(statuses);
  });

  it("shows the month's budget, what is used and what remains", async () => {
    await pool.query(
      `INSERT INTO source_url_fetch (source_url_id, method, credits_used, fetched_at)
       SELECT id, 'firecrawl_batch', 40, now() FROM source_url LIMIT 1`,
    );
    const response = await get("/v1/admin/ingest/budget");
    expect(response.statusCode, response.body).toBe(200);
    expect(adminIngestBudgetSchema.parse(JSON.parse(response.body))).toEqual({
      monthlyBudget: 3000,
      creditsUsedThisMonth: 40,
      creditsRemainingThisMonth: 2960,
      activeJobs: 1,
    });

    delete process.env.INGEST_MONTHLY_CREDIT_BUDGET;
    try {
      const unset = adminIngestBudgetSchema.parse(
        JSON.parse((await get("/v1/admin/ingest/budget")).body),
      );
      expect(unset).toMatchObject({ monthlyBudget: null, creditsRemainingThisMonth: null });
    } finally {
      process.env.INGEST_MONTHLY_CREDIT_BUDGET = "3000";
    }
  });

  it("leaves the signed API as it was", async () => {
    const response = await app.inject(signed("GET", "/v1/ingest/jobs"));
    expect(response.statusCode).toBe(200);
    const body: unknown = JSON.parse(response.body);
    expect(Array.isArray(body)).toBe(true);
    expect(JSON.stringify(body)).not.toContain("requestedBy");
  });

  it("writes no audit record for reading", async () => {
    await get("/v1/admin/ingest/jobs");
    await get("/v1/admin/ingest/budget");
    const audit = await get("/v1/admin/audit");
    expect(adminStaffAuditListSchema.parse(JSON.parse(audit.body)).total).toBe(0);
  });
});
