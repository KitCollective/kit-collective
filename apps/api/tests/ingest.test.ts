import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, resetDatabase } from "@kit/db";
import {
  canonicalRequestString,
  parseFkaUrl,
  signatureHeaderValue,
  upsertSourceUrl,
} from "@kit/ingest";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";
const SECRET = "test-ingest-hmac-secret";
const URL_A =
  "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-away-kit-343176/";
const URL_B =
  "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-home-kit-78241/";

/** Test helper: the value must exist. */
function must<T>(value: T | null | undefined, what = "value"): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${what}`);
  }
  return value;
}

type Method = "GET" | "POST";

function signed(method: Method, url: string, body?: unknown, extra: Record<string, string> = {}) {
  const payload = body === undefined ? "" : JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = signatureHeaderValue(
    SECRET,
    canonicalRequestString({ timestamp, method, pathWithQuery: url, body: payload }),
  );
  return {
    method,
    url,
    headers: {
      "x-kc-timestamp": timestamp,
      "x-kc-signature": signature,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...extra,
    },
    ...(body === undefined ? {} : { payload }),
  };
}

describe("/v1/ingest", () => {
  let app: NestFastifyApplication;
  let pool: ReturnType<typeof createDb>["pool"];

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.INGEST_HMAC_SECRET = SECRET;
    process.env.INGEST_MONTHLY_CREDIT_BUDGET = "3000";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    pool = createDb(DATABASE_URL).pool;
    for (const url of [URL_A, URL_B]) {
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
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("rejects unsigned, tampered and stale requests", async () => {
    expect((await app.inject({ method: "GET", url: "/v1/ingest/budget" })).statusCode).toBe(401);
    const good = signed("GET", "/v1/ingest/budget");
    const tampered = { ...good, url: "/v1/ingest/jobs" };
    expect((await app.inject(tampered)).statusCode).toBe(401);
    const stale = signed("GET", "/v1/ingest/budget");
    stale.headers["x-kc-timestamp"] = String(Math.floor(Date.now() / 1000) - 3600);
    expect((await app.inject(stale)).statusCode).toBe(401);
  });

  it("is closed when INGEST_HMAC_SECRET is not set", async () => {
    delete process.env.INGEST_HMAC_SECRET;
    try {
      expect((await app.inject(signed("GET", "/v1/ingest/budget"))).statusCode).toBe(503);
    } finally {
      process.env.INGEST_HMAC_SECRET = SECRET;
    }
  });

  it("returns the credit budget", async () => {
    const response = await app.inject(signed("GET", "/v1/ingest/budget"));
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ creditsUsedThisMonth: 0 });
  });

  it("signs the query string too", async () => {
    const response = await app.inject(signed("GET", "/v1/ingest/clubs?status=missing&limit=5"));
    expect(response.statusCode).toBe(200);
    expect(Array.isArray(JSON.parse(response.body))).toBe(true);
    expect(
      (await app.inject(signed("GET", "/v1/ingest/clubs/00000000-0000-4000-8000-000000000000")))
        .statusCode,
    ).toBe(404);
  });

  it("requires an Idempotency-Key on POST", async () => {
    const response = await app.inject(
      signed("POST", "/v1/ingest/jobs", { scope: { kind: "url", url: URL_A }, mode: "fetch" }),
    );
    expect(response.statusCode).toBe(400);
  });

  it("estimates a dry run without creating a job", async () => {
    const response = await app.inject(
      signed(
        "POST",
        "/v1/ingest/jobs",
        { scope: { kind: "urls", urls: [URL_A, URL_B] }, mode: "fetch", dryRun: true },
        { "idempotency-key": "dry-1" },
      ),
    );
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({
      dryRun: true,
      itemTotal: 2,
      creditsEstimated: 2,
    });
  });

  it("creates a job idempotently and controls it", async () => {
    const body = { scope: { kind: "url", url: URL_A }, mode: "fetch", maxCredits: 10 };
    const first = await app.inject(
      signed("POST", "/v1/ingest/jobs", body, { "idempotency-key": "job-1" }),
    );
    expect(first.statusCode).toBe(201);
    const job: { id: string; itemTotal: number } = JSON.parse(first.body);
    expect(job.itemTotal).toBe(1);

    const replay = await app.inject(
      signed("POST", "/v1/ingest/jobs", body, { "idempotency-key": "job-1" }),
    );
    expect(replay.statusCode).toBe(201);
    expect(replay.headers["idempotent-replayed"]).toBe("true");
    expect(JSON.parse(replay.body).id).toBe(job.id);

    const reused = await app.inject(
      signed(
        "POST",
        "/v1/ingest/jobs",
        { ...body, maxCredits: 11 },
        { "idempotency-key": "job-1" },
      ),
    );
    expect(reused.statusCode).toBe(422);
    const jobs = await pool.query("SELECT count(*)::int AS n FROM ingest_job");
    expect(jobs.rows[0]?.n).toBe(1);

    const view = await app.inject(signed("GET", `/v1/ingest/jobs/${job.id}`));
    expect(JSON.parse(view.body)).toMatchObject({ id: job.id, status: "queued" });
    const items = await app.inject(signed("GET", `/v1/ingest/jobs/${job.id}/items`));
    expect(JSON.parse(items.body)).toHaveLength(1);

    const pause = await app.inject(
      signed("POST", `/v1/ingest/jobs/${job.id}/pause`, undefined, { "idempotency-key": "p1" }),
    );
    expect(JSON.parse(pause.body)).toMatchObject({ status: "paused" });
    const resume = await app.inject(
      signed("POST", `/v1/ingest/jobs/${job.id}/resume`, undefined, { "idempotency-key": "r1" }),
    );
    expect(JSON.parse(resume.body)).toMatchObject({ status: "queued" });
    const cancel = await app.inject(
      signed("POST", `/v1/ingest/jobs/${job.id}/cancel`, undefined, { "idempotency-key": "c1" }),
    );
    expect(JSON.parse(cancel.body)).toMatchObject({ status: "cancelled" });
    const late = await app.inject(
      signed("POST", `/v1/ingest/jobs/${job.id}/pause`, undefined, { "idempotency-key": "p2" }),
    );
    expect(late.statusCode).toBe(409);

    const list = await app.inject(signed("GET", "/v1/ingest/jobs?status=cancelled"));
    expect(JSON.parse(list.body)).toHaveLength(1);
  });

  it("rejects invalid scopes", async () => {
    const response = await app.inject(
      signed(
        "POST",
        "/v1/ingest/jobs",
        { scope: { kind: "nope" } },
        { "idempotency-key": "bad-1" },
      ),
    );
    expect(response.statusCode).toBe(400);
  });

  it("lists issues and resolves them", async () => {
    const created = await pool.query<{ id: string }>(
      `INSERT INTO ingest_issue (code, severity, stage, message, fingerprint)
       VALUES ('unmapped_team', 'error', 'validate', 'Team not mapped', 'fp-1') RETURNING id`,
    );
    const issueId = must(created.rows[0]?.id, "issue id");
    const list = await app.inject(signed("GET", "/v1/ingest/issues?code=unmapped_team"));
    const parsed: { items: { id: string }[]; summary: unknown[] } = JSON.parse(list.body);
    expect(parsed.items.map((i) => i.id)).toContain(issueId);
    const resolved = await app.inject(
      signed(
        "POST",
        `/v1/ingest/issues/${issueId}/resolve`,
        { resolution: "mapped by hand" },
        { "idempotency-key": "i1" },
      ),
    );
    expect(resolved.statusCode).toBe(200);
    expect(JSON.parse(resolved.body)).toEqual({ issueId, resolved: true });
    const again = await app.inject(
      signed(
        "POST",
        `/v1/ingest/issues/${issueId}/resolve`,
        { resolution: "again" },
        { "idempotency-key": "i2" },
      ),
    );
    expect(again.statusCode).toBe(404);
  });
});
