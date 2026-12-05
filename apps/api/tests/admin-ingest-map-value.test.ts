import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminIngestMappingListSchema,
  adminIngestMappingSaveResultSchema,
  adminIngestMappingTargetListSchema,
  adminStaffAuditListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import { recordIssue, resolveIssue } from "@kit/ingest-core";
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
type Account = { id: string; token: string };
type Code = "unmapped_competition" | "unmapped_manufacturer";

/** Staff maps a source value, and the pages it blocked are parsed again (ticket 40). */
describe("Admin ingest map a value", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let premiership: string;
  let macron: string;
  let pageCount = 0;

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
  const save = (payload: Record<string, unknown>, who: Account | null = staff) =>
    app.inject({ method: "PUT", url: "/v1/admin/ingest/mappings", payload, headers: as(who) });

  async function saved(payload: Record<string, unknown>) {
    const response = await save(payload);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestMappingSaveResultSchema.parse(JSON.parse(response.body));
  }

  async function targets(query: string) {
    const response = await get(`/v1/admin/ingest/mapping-targets${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestMappingTargetListSchema.parse(JSON.parse(response.body)).rows;
  }

  async function list(query: string) {
    const response = await get(`/v1/admin/ingest/mappings${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestMappingListSchema.parse(JSON.parse(response.body)).rows;
  }

  /** Issues naming the value on this many source pages, the first `archived` with a stored copy. */
  async function unmapped(
    code: Code,
    name: string,
    fkaId: string | null,
    pages: number,
    archived = 0,
  ) {
    for (let page = 0; page < pages; page += 1) {
      pageCount += 1;
      const url = `https://www.footballkitarchive.com/map-kit-${600000 + pageCount}/`;
      const su = await pool.query<{ id: string }>(
        `INSERT INTO source_url (source, external_id, url, slug, slug_stem, item_kind, status)
         VALUES ('fka', $1, $2, $3, $3, 'kit', 'fetched') RETURNING id`,
        [String(600000 + pageCount), url, `map-kit-${600000 + pageCount}`],
      );
      const sourceUrlId = su.rows[0]?.id ?? null;
      if (page < archived) {
        await pool.query(
          `INSERT INTO raw_page (source_url_id, url, http_status, sha256, fetch_method)
           VALUES ($1, $2, 200, 'sha', 'firecrawl_batch')`,
          [sourceUrlId, url],
        );
      }
      await recordIssue(pool, {
        code,
        severity: "warning",
        stage: "validate",
        message: `${name} is not mapped`,
        sourceUrlId,
        details: { name, fkaId },
        fingerprint: `${code}-${name}-${pageCount}`,
      });
    }
  }

  async function openIssues(name: string) {
    const result = await pool.query<{
      code: string;
      resolved_by: string | null;
      resolution: string | null;
    }>(
      "SELECT code, resolved_by, resolution FROM ingest_issue WHERE details->>'name' = $1 ORDER BY code",
      [name],
    );
    return result.rows;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));

    const competition = await pool.query<{ id: string }>(
      `INSERT INTO competition (kind, slug, name) VALUES ('league', 'scottish-premiership',
         'Scottish Premiership') RETURNING id`,
    );
    premiership = competition.rows[0]?.id ?? "";
    const maker = await pool.query<{ id: string }>(
      "INSERT INTO manufacturer DEFAULT VALUES RETURNING id",
    );
    macron = maker.rows[0]?.id ?? "";
    await pool.query(
      `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
       VALUES ('manufacturer', $1, 'en', 'label', 'Macron')`,
      [macron],
    );

    await unmapped("unmapped_competition", "Scottish Cup", "c1", 3, 2);
    // The same id on a manufacturer issue is another value, which a competition mapping leaves.
    await unmapped("unmapped_manufacturer", "Scottish Cup", "c1", 1);
    await unmapped("unmapped_manufacturer", "Erreà", "m1", 2, 1);
    await unmapped("unmapped_competition", "Friendly", null, 1);
    await unmapped("unmapped_competition", "Testimonial", null, 1, 1);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      rawBody: true,
    });
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    staff = await register("map-value-staff@example.com");
    collector = await register("map-value-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, and a bad request", async () => {
    const body = { kind: "competition", key: "c1", target: { type: "dropped" } };
    expect((await save(body, null)).statusCode).toBe(401);
    expect((await save(body, collector)).statusCode).toBe(403);
    expect(
      (await save({ kind: "sponsor", key: "c1", target: { type: "dropped" } })).statusCode,
    ).toBe(400);
    expect((await save({ kind: "competition", key: "c1" })).statusCode).toBe(400);
    expect(
      (await get("/v1/admin/ingest/mapping-targets?kind=competition", collector)).statusCode,
    ).toBe(403);
    expect((await get("/v1/admin/ingest/mapping-targets?kind=competition")).statusCode).toBe(400);
  });

  it("refuses a target that is not of the value's kind, and changes nothing", async () => {
    const response = await save({
      kind: "competition",
      key: "c1",
      target: { type: "map", id: macron },
    });
    expect(response.statusCode).toBe(400);
    expect((await openIssues("Scottish Cup")).every((row) => row.resolved_by === null)).toBe(true);
    const ref = await pool.query("SELECT 1 FROM external_ref WHERE external_id = 'c1'");
    expect(ref.rows).toHaveLength(0);
  });

  it("finds competitions and manufacturers by name to map to", async () => {
    expect(await targets("?kind=competition&q=premiership")).toEqual([
      { id: premiership, name: "Scottish Premiership" },
    ]);
    expect(await targets("?kind=manufacturer&q=MAC")).toEqual([{ id: macron, name: "Macron" }]);
    expect(await targets("?kind=manufacturer&q=premiership")).toEqual([]);
    // A wildcard in the search is searched for, not matched against everything.
    expect(await targets("?kind=manufacturer&q=%25")).toEqual([]);
  });

  it("maps a competition, resolves its issues and parses its archived pages again", async () => {
    const result = await saved({
      kind: "competition",
      key: "c1",
      target: { type: "map", id: premiership },
    });
    expect(result).toMatchObject({ issuesResolved: 3, pagesQueued: 2 });
    expect(result.jobId).not.toBeNull();

    const job = await pool.query<{
      mode: string;
      status: string;
      requested_by: string;
      item_total: number;
    }>("SELECT mode, status, requested_by, item_total FROM ingest_job WHERE id = $1", [
      result.jobId,
    ]);
    expect(job.rows[0]).toEqual({
      mode: "reparse",
      status: "queued",
      requested_by: staff.id,
      item_total: 2,
    });
    const ref = await pool.query(
      "SELECT internal_id, dropped FROM external_ref WHERE entity_kind = 'competition' AND external_id = 'c1'",
    );
    expect(ref.rows).toEqual([{ internal_id: premiership, dropped: false }]);
    expect(await openIssues("Scottish Cup")).toEqual([
      { code: "unmapped_competition", resolved_by: staff.id, resolution: "Mapped in Admin" },
      { code: "unmapped_competition", resolved_by: staff.id, resolution: "Mapped in Admin" },
      { code: "unmapped_competition", resolved_by: staff.id, resolution: "Mapped in Admin" },
      { code: "unmapped_manufacturer", resolved_by: null, resolution: null },
    ]);

    const mapped = (await list("?view=mapped&limit=100")).find((row) => row.key === "c1");
    expect(mapped).toMatchObject({
      openIssues: 0,
      mapsTo: { id: premiership, name: "Scottish Premiership" },
    });
    // No credits: a reparse reads the stored copy.
    const credits = await pool.query("SELECT credits_estimated FROM ingest_job WHERE id = $1", [
      result.jobId,
    ]);
    expect(credits.rows[0]).toEqual({ credits_estimated: 0 });
    // Only a manufacturer value becomes an alias.
    const aliases = await pool.query(
      "SELECT 1 FROM catalog_label WHERE entity_id = $1 AND kind = 'alias'",
      [premiership],
    );
    expect(aliases.rows).toHaveLength(0);
  });

  it("marks a value dropped, and a page with no stored copy queues nothing", async () => {
    const result = await saved({
      kind: "competition",
      key: "name:friendly",
      target: { type: "dropped" },
    });
    expect(result).toEqual({ issuesResolved: 1, pagesQueued: 0, jobId: null });
    expect(await openIssues("Friendly")).toEqual([
      { code: "unmapped_competition", resolved_by: staff.id, resolution: "Dropped in Admin" },
    ]);
    expect((await list("?view=dropped")).map((row) => row.key)).toEqual(["name:friendly"]);
  });

  it("lets an issue resolve map a value staff dropped", async () => {
    await recordIssue(pool, {
      code: "unmapped_competition",
      severity: "warning",
      stage: "validate",
      message: "Friendly is not mapped",
      sourceUrlId: null,
      details: { name: "Friendly", fkaId: null },
      fingerprint: "friendly-after-drop",
    });
    const issue = await pool.query<{ id: string }>(
      "SELECT id FROM ingest_issue WHERE fingerprint = 'friendly-after-drop'",
    );
    await resolveIssue(pool, issue.rows[0]?.id ?? "", {
      resolvedBy: staff.id,
      resolution: "x",
      mapping: {
        source: "fka",
        entityKind: "competition",
        externalId: "name:friendly",
        internalId: premiership,
      },
    });
    const ref = await pool.query(
      "SELECT internal_id, dropped FROM external_ref WHERE external_id = 'name:friendly'",
    );
    expect(ref.rows).toEqual([{ internal_id: premiership, dropped: false }]);
    // Back as it was, for the tests after.
    await saved({ kind: "competition", key: "name:friendly", target: { type: "dropped" } });
  });

  it("maps a value staff dropped earlier", async () => {
    await saved({ kind: "competition", key: "name:testimonial", target: { type: "dropped" } });
    const result = await saved({
      kind: "competition",
      key: "name:testimonial",
      target: { type: "map", id: premiership },
    });
    // The issue was resolved when it was dropped, so nothing is left to parse again.
    expect(result).toEqual({ issuesResolved: 0, pagesQueued: 0, jobId: null });
    const ref = await pool.query(
      "SELECT internal_id, dropped FROM external_ref WHERE external_id = 'name:testimonial'",
    );
    expect(ref.rows).toEqual([{ internal_id: premiership, dropped: false }]);
  });

  it("keeps a mapped manufacturer's source name as its alias, once", async () => {
    const result = await saved({
      kind: "manufacturer",
      key: "m1",
      target: { type: "map", id: macron },
    });
    expect(result).toMatchObject({ issuesResolved: 2, pagesQueued: 1 });
    await saved({ kind: "manufacturer", key: "m1", target: { type: "map", id: macron } });
    const aliases = await pool.query(
      `SELECT locale, text, source FROM catalog_label
       WHERE entity_type = 'manufacturer' AND entity_id = $1 AND kind = 'alias'`,
      [macron],
    );
    expect(aliases.rows).toEqual([{ locale: "mul", text: "Erreà", source: "admin" }]);
  });

  it("records each save in the audit log with what it changed", async () => {
    const audit = await get("/v1/admin/audit?limit=100");
    const rows = adminStaffAuditListSchema
      .parse(JSON.parse(audit.body))
      .rows.filter((row) => row.action === "ingest_mapping.saved");
    // Every save is recorded, a repeat too.
    expect(rows).toHaveLength(7);
    const ref = await pool.query<{ id: string }>(
      "SELECT id FROM external_ref WHERE entity_kind = 'competition' AND external_id = 'c1'",
    );
    const first = rows.find((row) => row.target.id === ref.rows[0]?.id);
    expect(first).toMatchObject({
      actor: { id: staff.id },
      target: { type: "ingest_mapping" },
      before: null,
      after: {
        kind: "competition",
        key: "c1",
        mapsTo: premiership,
        dropped: false,
        issuesResolved: 3,
        pagesQueued: 2,
      },
    });
    const remap = rows.find(
      (row) => row.after?.key === "name:testimonial" && row.after?.dropped === false,
    );
    expect(remap?.before).toEqual({ mapsTo: null, dropped: true });
  });
});
