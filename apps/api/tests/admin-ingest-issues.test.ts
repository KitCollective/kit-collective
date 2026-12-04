import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminIngestIssueListSchema,
  adminStaffAuditListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import {
  canonicalRequestString,
  ISSUE_CODES,
  parseFkaUrl,
  recordIssue,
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

/** Staff works through the ingest issues in Admin (ticket 37). */
describe("Admin ingest issues", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let club: string;
  let ids: { blocked: string; team: string; competition: string; resolved: string };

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

  const as = (who: Account | null) => (who ? { authorization: `Bearer ${who.token}` } : {});
  const get = (url: string, who: Account | null = staff) =>
    app.inject({ method: "GET", url, headers: as(who) });
  const resolve = (id: string, payload: unknown, who: Account | null = staff) =>
    app.inject({
      method: "POST",
      url: `/v1/admin/ingest/issues/${id}/resolve`,
      headers: { ...as(who), "content-type": "application/json" },
      payload: JSON.stringify(payload),
    });

  async function list(query = "") {
    const response = await get(`/v1/admin/ingest/issues${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestIssueListSchema.parse(JSON.parse(response.body));
  }

  async function records() {
    const response = await get("/v1/admin/audit?action=ingest_issue.resolved");
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  async function issueId(code: string): Promise<string> {
    const found = await pool.query<{ id: string }>(
      "SELECT id FROM ingest_issue WHERE code = $1 ORDER BY created_at LIMIT 1",
      [code],
    );
    return found.rows[0]?.id ?? "";
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.INGEST_HMAC_SECRET = SECRET;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));
    const country = await pool.query<{ id: string }>(
      "INSERT INTO country (iso3166) VALUES ('GB-SCT') RETURNING id",
    );
    const created = await pool.query<{ id: string }>(
      "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
      [country.rows[0]?.id],
    );
    club = created.rows[0]?.id ?? "";

    const facts = parseFkaUrl(URLS[0] ?? "");
    if (!facts) throw new Error("fixture url");
    const sourceUrlId = await upsertSourceUrl(pool, facts);
    await recordIssue(pool, {
      code: "http_403",
      severity: "error",
      stage: "fetch",
      message: "Blocked by the source",
      sourceUrlId,
    });
    await recordIssue(pool, {
      code: "unmapped_team",
      severity: "error",
      stage: "validate",
      message: "Team Inverness CT is not mapped",
      sourceUrlId,
      field: "team",
      details: { teamName: "Inverness CT", fkaTeamId: 9999, fkaTeamSlug: "inverness" },
    });
    await recordIssue(pool, {
      code: "unmapped_competition",
      severity: "warning",
      stage: "validate",
      message: "Competition Scottish Cup is not mapped",
      field: "competition",
      fingerprint: "competition-scottish-cup",
    });
    await recordIssue(pool, {
      code: "http_404",
      severity: "error",
      stage: "fetch",
      message: "Gone",
      fingerprint: "already-resolved",
    });
    await pool.query(
      `UPDATE ingest_issue SET resolved_at = now() - interval '1 day', resolved_by = 'ingest-api',
         resolution = 'Page removed at the source' WHERE code = 'http_404'`,
    );
    // Oldest to newest last seen: the competition warning, the team, the 403.
    await pool.query(
      "UPDATE ingest_issue SET last_seen_at = now() - interval '3 hours' WHERE code = 'unmapped_competition'",
    );
    await pool.query(
      "UPDATE ingest_issue SET last_seen_at = now() - interval '2 hours' WHERE code = 'unmapped_team'",
    );
    ids = {
      blocked: await issueId("http_403"),
      team: await issueId("unmapped_team"),
      competition: await issueId("unmapped_competition"),
      resolved: await issueId("http_404"),
    };

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      rawBody: true,
    });
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    staff = await register("issues-staff@example.com");
    collector = await register("issues-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, a bad filter and a bad resolution", async () => {
    expect((await get("/v1/admin/ingest/issues", null)).statusCode).toBe(401);
    expect((await get("/v1/admin/ingest/issues", collector)).statusCode).toBe(403);
    expect((await resolve(ids.blocked, { resolution: "x" }, null)).statusCode).toBe(401);
    expect((await resolve(ids.blocked, { resolution: "x" }, collector)).statusCode).toBe(403);
    expect((await get("/v1/admin/ingest/issues?severity=fatal")).statusCode).toBe(400);
    expect((await get("/v1/admin/ingest/issues?stage=bake")).statusCode).toBe(400);
    for (const payload of [{}, { resolution: "  " }, { resolution: "x".repeat(501) }]) {
      expect((await resolve(ids.blocked, payload)).statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect((await resolve("not-a-uuid", { resolution: "x" })).statusCode).toBe(400);
    expect(await records()).toEqual([]);
  });

  it("lists open issues newest first, with the reason, page, team and count per code", async () => {
    const { rows, total, facets } = await list();
    expect(total).toBe(3);
    expect(rows.map((row) => row.id)).toEqual([ids.blocked, ids.team, ids.competition]);
    expect(rows[0]).toMatchObject({
      code: "http_403",
      reason: ISSUE_CODES.http_403,
      severity: "error",
      stage: "fetch",
      url: URLS[0],
      team: null,
      resolvedAt: null,
    });
    expect(rows[1]).toMatchObject({
      code: "unmapped_team",
      team: { fkaTeamId: "9999", name: "Inverness CT" },
    });
    expect(rows[2]).toMatchObject({ severity: "warning", url: null });
    expect(facets.code).toEqual(
      expect.arrayContaining([
        { value: "http_403", label: ISSUE_CODES.http_403, count: 1 },
        { value: "unmapped_team", label: ISSUE_CODES.unmapped_team, count: 1 },
      ]),
    );
    expect(facets.code.find((facet) => facet.value === "http_404")).toBeUndefined();
  });

  it("counts Open and Resolved under the filters, and each filter's values without itself (ticket 47)", async () => {
    const all = await list();
    expect(all.views).toEqual({ open: 3, resolved: 1 });
    expect(all.facets.severity).toEqual([
      { value: "error", count: 2 },
      { value: "warning", count: 1 },
    ]);
    expect(all.facets.stage).toEqual([
      { value: "validate", count: 2 },
      { value: "fetch", count: 1 },
    ]);
    expect(all.facets.code.map((facet) => facet.value)).toEqual([
      "http_403",
      "unmapped_competition",
      "unmapped_team",
    ]);

    expect(all.totalAll).toBe(3);
    const fetch = await list("?stage=fetch");
    expect(fetch.views).toEqual({ open: 1, resolved: 1 });
    // Every issue in the view, whatever the filters: what "filtered from" counts.
    expect(fetch.totalAll).toBe(3);
    expect((await list("?open=false&stage=validate")).totalAll).toBe(1);
    // Its own values stay; the others narrow to the stage.
    expect(fetch.facets.stage).toEqual(all.facets.stage);
    expect(fetch.facets.severity).toEqual([{ value: "error", count: 1 }]);
    expect(fetch.facets.code.map((facet) => facet.value)).toEqual(["http_403"]);

    const warnings = await list("?severity=warning&code=unmapped_competition");
    expect(warnings.views).toEqual({ open: 1, resolved: 0 });
    expect(warnings.facets.severity).toEqual([{ value: "warning", count: 1 }]);
    expect(warnings.facets.code).toEqual([
      { value: "unmapped_competition", label: ISSUE_CODES.unmapped_competition, count: 1 },
    ]);

    // The resolved view counts its own values.
    const resolved = await list("?open=false");
    expect(resolved.facets.code).toEqual([
      { value: "http_404", label: ISSUE_CODES.http_404, count: 1 },
    ]);
  });

  it("filters by code, severity, stage and resolved, and pages", async () => {
    expect((await list("?code=unmapped_team")).rows.map((row) => row.id)).toEqual([ids.team]);
    expect((await list("?severity=warning")).rows.map((row) => row.id)).toEqual([ids.competition]);
    expect((await list("?stage=fetch")).rows.map((row) => row.id)).toEqual([ids.blocked]);
    const resolved = await list("?open=false");
    expect(resolved.rows).toEqual([
      expect.objectContaining({
        id: ids.resolved,
        resolvedBy: "Signed API",
        resolution: "Page removed at the source",
      }),
    ]);
    const page = await list("?limit=1&offset=1");
    expect(page.total).toBe(3);
    expect(page.rows.map((row) => row.id)).toEqual([ids.team]);
  });

  it("resolves an issue with a resolution and records it; it is resolved once", async () => {
    const response = await resolve(ids.blocked, { resolution: "Retried later, it went through" });
    expect(response.statusCode, response.body).toBe(204);
    expect((await list()).rows.map((row) => row.id)).not.toContain(ids.blocked);
    const done = (await list("?open=false")).rows.find((row) => row.id === ids.blocked);
    expect(done).toMatchObject({
      resolvedBy: "issues-staff@example.com",
      resolution: "Retried later, it went through",
    });

    const [record] = await records();
    expect(record).toMatchObject({
      actor: { id: staff.id },
      action: "ingest_issue.resolved",
      target: { type: "ingest_issue", id: ids.blocked },
      before: { code: "http_403", open: true },
      after: { open: false },
      reason: "Retried later, it went through",
    });

    expect((await resolve(ids.blocked, { resolution: "Again" })).statusCode).toBe(404);
    expect(
      (await resolve("00000000-0000-4000-8000-000000000037", { resolution: "x" })).statusCode,
    ).toBe(404);
    expect(await records()).toHaveLength(1);
  });

  it("maps an unmapped team to a club while resolving, and refuses a mapping that cannot be", async () => {
    const noTeam = await resolve(ids.competition, { resolution: "x", organizationId: club });
    expect(noTeam.statusCode).toBe(400);
    const unknown = await resolve(ids.team, {
      resolution: "x",
      organizationId: "00000000-0000-4000-8000-000000000038",
    });
    expect(unknown.statusCode).toBe(400);
    expect((await list()).rows.map((row) => row.id)).toContain(ids.team);

    const mapped = await resolve(ids.team, {
      resolution: "Inverness CT is Inverness Caledonian Thistle",
      organizationId: club,
    });
    expect(mapped.statusCode, mapped.body).toBe(204);
    const refs = await pool.query(
      `SELECT internal_id FROM external_ref
       WHERE source = 'fka' AND entity_kind = 'organization' AND external_id = '9999'`,
    );
    expect(refs.rows).toEqual([{ internal_id: club }]);
    const [record] = await records();
    expect(record).toMatchObject({
      target: { type: "ingest_issue", id: ids.team },
      after: { open: false, organizationId: club, fkaTeamId: "9999" },
    });
  });

  it("resolves nothing and maps nothing when the record cannot be written", async () => {
    await recordIssue(pool, {
      code: "unmapped_team",
      severity: "error",
      stage: "validate",
      message: "Team Ross is not mapped",
      details: { teamName: "Ross", fkaTeamId: 7777 },
      fingerprint: "ross-team",
    });
    const rossIssue = (
      await pool.query<{ id: string }>(
        "SELECT id FROM ingest_issue WHERE fingerprint = 'ross-team'",
      )
    ).rows[0]?.id;
    await pool.query(`
      CREATE FUNCTION refuse_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'audit is down'; END $$;
      CREATE TRIGGER refuse_audit BEFORE INSERT ON staff_audit
      FOR EACH ROW EXECUTE FUNCTION refuse_audit();
    `);
    try {
      const response = await resolve(rossIssue ?? "", {
        resolution: "Ross is Ross County",
        organizationId: club,
      });
      expect(response.statusCode).toBe(500);
    } finally {
      await pool.query("DROP TRIGGER refuse_audit ON staff_audit; DROP FUNCTION refuse_audit();");
    }
    expect((await list()).rows.map((row) => row.id)).toContain(rossIssue);
    const refs = await pool.query(
      "SELECT 1 FROM external_ref WHERE source = 'fka' AND external_id = '7777'",
    );
    expect(refs.rows).toEqual([]);
  });

  it("leaves the signed API's issue list as it was", async () => {
    const url = "/v1/ingest/issues";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const response = await app.inject({
      method: "GET",
      url,
      headers: {
        "x-kc-timestamp": timestamp,
        "x-kc-signature": signatureHeaderValue(
          SECRET,
          canonicalRequestString({ timestamp, method: "GET", pathWithQuery: url, body: "" }),
        ),
      },
    });
    expect(response.statusCode).toBe(200);
    expect(Object.keys(JSON.parse(response.body)).sort()).toEqual(["items", "summary"]);
  });

  it("lists and filters an issue the image worker raised", async () => {
    // The image worker records its own stage (migration 0050); the list must not fail on it.
    await recordIssue(pool, {
      code: "image_fetch_failed",
      severity: "warning",
      stage: "image",
      message: "Kit image could not be downloaded",
      fingerprint: "image:image_fetch_failed:demo",
    });
    const all = await get("/v1/admin/ingest/issues");
    expect(all.statusCode, all.body).toBe(200);
    const images = await list("?stage=image");
    expect(images.rows.map((row) => row.code)).toEqual(["image_fetch_failed"]);
    expect(images.rows[0]?.stage).toBe("image");
  });
});
