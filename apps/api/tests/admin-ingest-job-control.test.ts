import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminIngestJobItemListSchema,
  adminIngestJobRowSchema,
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

/** Staff reads one ingest job and pauses, resumes, cancels and retries it (ticket 35). */
describe("Admin ingest job controls", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let keys = 0;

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

  /** A job over both pages, made through the signed API. */
  async function createJob(): Promise<string> {
    keys += 1;
    const request = signed("POST", "/v1/ingest/jobs", {
      scope: { kind: "urls", urls: URLS },
      mode: "fetch",
    });
    const response = await app.inject({
      ...request,
      headers: { ...request.headers, "idempotency-key": `control-${keys}` },
    });
    expect(response.statusCode, response.body).toBe(201);
    const body: unknown = JSON.parse(response.body);
    if (typeof body !== "object" || body === null || !("id" in body)) {
      throw new Error(`No job id in ${response.body}`);
    }
    return String(body.id);
  }

  const as = (who: Account | null) => (who ? { authorization: `Bearer ${who.token}` } : {});
  const get = (url: string, who: Account | null = staff) =>
    app.inject({ method: "GET", url, headers: as(who) });
  const control = (id: string, action: string, who: Account | null = staff) =>
    app.inject({ method: "POST", url: `/v1/admin/ingest/jobs/${id}/${action}`, headers: as(who) });

  async function statusOf(id: string): Promise<string> {
    const response = await get(`/v1/admin/ingest/jobs/${id}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestJobRowSchema.parse(JSON.parse(response.body)).status;
  }

  async function records(id: string) {
    const response = await get(`/v1/admin/audit?targetId=${id}`);
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.INGEST_HMAC_SECRET = SECRET;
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
    staff = await register("control-staff@example.com");
    collector = await register("control-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, a bad id, an unknown control or job", async () => {
    const id = await createJob();
    for (const request of [
      () => get(`/v1/admin/ingest/jobs/${id}`, null),
      () => get(`/v1/admin/ingest/jobs/${id}/items`, null),
      () => control(id, "pause", null),
    ]) {
      expect((await request()).statusCode).toBe(401);
    }
    expect((await get(`/v1/admin/ingest/jobs/${id}`, collector)).statusCode).toBe(403);
    expect((await control(id, "pause", collector)).statusCode).toBe(403);
    expect((await get("/v1/admin/ingest/jobs/not-a-uuid")).statusCode).toBe(400);
    expect((await control(id, "explode")).statusCode).toBe(400);
    expect((await get(`/v1/admin/ingest/jobs/${id}/items?status=sleeping`)).statusCode).toBe(400);
    const unknown = "00000000-0000-4000-8000-000000000035";
    expect((await get(`/v1/admin/ingest/jobs/${unknown}`)).statusCode).toBe(404);
    expect((await get(`/v1/admin/ingest/jobs/${unknown}/items`)).statusCode).toBe(404);
    expect((await control(unknown, "pause")).statusCode).toBe(404);
    expect(await records(id)).toEqual([]);
  });

  it("reads one job, and its pages with the URL and last error, paged and by state", async () => {
    const id = await createJob();
    await pool.query(
      `UPDATE ingest_job_item SET status = 'quarantined', last_error_code = 'not_a_kit_page',
         updated_at = now() + interval '1 minute'
       WHERE id = (SELECT id FROM ingest_job_item WHERE job_id = $1 ORDER BY id LIMIT 1)`,
      [id],
    );

    const job = adminIngestJobRowSchema.parse(
      JSON.parse((await get(`/v1/admin/ingest/jobs/${id}`)).body),
    );
    expect(job).toMatchObject({
      id,
      scope: { kind: "urls" },
      status: "queued",
      items: { pending: 1, quarantined: 1 },
      requestedBy: "ingest-api",
    });

    const items = async (query = "") =>
      adminIngestJobItemListSchema.parse(
        JSON.parse((await get(`/v1/admin/ingest/jobs/${id}/items${query}`)).body),
      );
    const all = await items();
    expect(all.total).toBe(2);
    expect(all.rows[0]).toMatchObject({ status: "quarantined", lastErrorCode: "not_a_kit_page" });
    expect(URLS).toContain(all.rows[0]?.url);
    expect((await items("?limit=1&offset=1")).rows.map((row) => row.status)).toEqual(["pending"]);
    const quarantined = await items("?status=quarantined");
    expect(quarantined.total).toBe(1);
    expect(quarantined.rows.map((row) => row.lastErrorCode)).toEqual(["not_a_kit_page"]);
  });

  it("pauses and resumes a job, each recorded with the status before and after", async () => {
    const id = await createJob();

    const paused = await control(id, "pause");
    expect(paused.statusCode, paused.body).toBe(200);
    expect(adminIngestJobRowSchema.parse(JSON.parse(paused.body)).status).toBe("paused");
    // The signed API sees the same job.
    const seen = await app.inject(signed("GET", `/v1/ingest/jobs/${id}`));
    expect(JSON.parse(seen.body)).toMatchObject({ status: "paused" });

    const resumed = await control(id, "resume");
    expect(resumed.statusCode, resumed.body).toBe(200);
    expect(await statusOf(id)).toBe("queued");

    const trail = await records(id);
    expect(trail.map((row) => [row.action, row.before, row.after])).toEqual([
      ["ingest_job.resumed", { status: "paused" }, { status: "queued" }],
      ["ingest_job.paused", { status: "queued" }, { status: "paused" }],
    ]);
    expect(trail[0]).toMatchObject({
      actor: { id: staff.id },
      target: { type: "ingest_job", id },
      reason: null,
    });
  });

  it("refuses a control the status does not allow, with a sentence, and records nothing", async () => {
    const id = await createJob();
    const resume = await control(id, "resume");
    expect(resume.statusCode).toBe(409);
    expect(JSON.parse(resume.body).message).toMatch(/cannot be resumed/);
    const retry = await control(id, "retry");
    expect(retry.statusCode).toBe(409);
    expect(JSON.parse(retry.body).message).toMatch(/cannot be retried/);

    // A paused job is not paused again.
    expect((await control(id, "pause")).statusCode).toBe(200);
    const again = await control(id, "pause");
    expect(again.statusCode).toBe(409);
    expect(JSON.parse(again.body).message).toMatch(/A paused job cannot be paused/);
    expect((await records(id)).map((row) => row.action)).toEqual(["ingest_job.paused"]);

    await pool.query("UPDATE ingest_job SET status = 'completed' WHERE id = $1", [id]);
    for (const action of ["pause", "cancel", "resume"]) {
      const refused = await control(id, action);
      expect(refused.statusCode, action).toBe(409);
    }
    expect(await statusOf(id)).toBe("completed");
    // Only the one pause that was allowed is recorded; no refused control adds a record.
    expect((await records(id)).map((row) => row.action)).toEqual(["ingest_job.paused"]);
  });

  it("cancels a job's waiting pages, and retries them", async () => {
    const id = await createJob();

    const cancelled = await control(id, "cancel");
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(adminIngestJobRowSchema.parse(JSON.parse(cancelled.body))).toMatchObject({
      status: "cancelled",
      items: { cancelled: 2 },
    });

    const retried = await control(id, "retry");
    expect(retried.statusCode, retried.body).toBe(200);
    expect(adminIngestJobRowSchema.parse(JSON.parse(retried.body))).toMatchObject({
      status: "queued",
      items: { pending: 2 },
    });

    const [retry, cancel] = await records(id);
    expect(retry).toMatchObject({
      action: "ingest_job.retried",
      before: { status: "cancelled" },
      after: { status: "queued", requeued: 2 },
    });
    expect(cancel).toMatchObject({
      action: "ingest_job.cancelled",
      after: { status: "cancelled" },
    });
  });

  it("leaves the signed API's own controls as they were", async () => {
    const id = await createJob();
    await pool.query("UPDATE ingest_job SET status = 'completed' WHERE id = $1", [id]);
    const request = signed("POST", `/v1/ingest/jobs/${id}/cancel`);
    const response = await app.inject({
      ...request,
      headers: { ...request.headers, "idempotency-key": `signed-cancel-${id}` },
    });
    // The signed API answers a cancel on a finished job with its status, as before.
    expect(response.statusCode, response.body).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ status: "completed" });
    expect(await records(id)).toEqual([]);
  });
});
