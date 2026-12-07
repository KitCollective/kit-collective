import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminIngestMappingListSchema,
  adminStaffAuditListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import { recordIssue } from "@kit/ingest-core";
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

/** Staff sees every source value and what it means (ticket 39). */
describe("Admin ingest mappings", () => {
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

  async function list(query = "") {
    const response = await get(`/v1/admin/ingest/mappings${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestMappingListSchema.parse(JSON.parse(response.body));
  }

  /** An issue that the ingest could not map a value on this many source pages. */
  async function unmapped(
    code: "unmapped_competition" | "unmapped_manufacturer",
    name: string,
    fkaId: string | null,
    pages: number,
    resolved = false,
  ) {
    for (let page = 0; page < pages; page += 1) {
      pageCount += 1;
      const su = await pool.query<{ id: string }>(
        `INSERT INTO source_url (source, external_id, url, slug, slug_stem, item_kind, status)
         VALUES ('fka', $1, $2, $3, $3, 'kit', 'fetched') RETURNING id`,
        [
          String(500000 + pageCount),
          `https://www.footballkitarchive.com/kit-${pageCount}/`,
          `kit-${pageCount}`,
        ],
      );
      await recordIssue(pool, {
        code,
        severity: "warning",
        stage: "validate",
        message: `${name} is not mapped`,
        sourceUrlId: su.rows[0]?.id ?? null,
        details: { name, fkaId },
        fingerprint: `${code}-${name}-${pageCount}`,
      });
    }
    if (resolved) {
      await pool.query(
        `UPDATE ingest_issue SET resolved_at = now(), resolved_by = 'ingest-api', resolution = 'x'
         WHERE details->>'name' = $1`,
        [name],
      );
    }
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

    await unmapped("unmapped_competition", "Scottish Cup", "c1", 3);
    await unmapped("unmapped_manufacturer", "Erreà", "m1", 2);
    await unmapped("unmapped_competition", "Friendly", null, 1);
    await unmapped("unmapped_competition", "League Cup", "c2", 1, true);
    await unmapped("unmapped_competition", "SPL", "c3", 2, true);
    await unmapped("unmapped_competition", "Pre-season Friendly", null, 2);
    await pool.query(
      `INSERT INTO external_ref (source, entity_kind, external_id, internal_id, dropped) VALUES
         ('fka', 'competition', 'c3', $1, false),
         ('fka', 'manufacturer', 'm2', $2, false),
         ('fka', 'competition', 'name:pre-season friendly', NULL, true)`,
      [premiership, macron],
    );

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      rawBody: true,
    });
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    staff = await register("mappings-staff@example.com");
    collector = await register("mappings-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, and a bad filter", async () => {
    expect((await get("/v1/admin/ingest/mappings", null)).statusCode).toBe(401);
    expect((await get("/v1/admin/ingest/mappings", collector)).statusCode).toBe(403);
    expect((await get("/v1/admin/ingest/mappings?view=maybe")).statusCode).toBe(400);
    expect((await get("/v1/admin/ingest/mappings?kind=kit_type")).statusCode).toBe(400);
  });

  it("lists the values an issue still waits on, the most-carried first", async () => {
    const { rows, total } = await list();
    expect(total).toBe(3);
    expect(rows.map((row) => row.name)).toEqual(["Scottish Cup", "Erreà", "Friendly"]);
    expect(rows[0]).toEqual({
      kind: "competition",
      key: "c1",
      name: "Scottish Cup",
      fkaId: "c1",
      pages: 3,
      openIssues: 3,
      mapsTo: null,
      dropped: false,
    });
    expect(rows[2]).toMatchObject({ key: "name:friendly", fkaId: null, pages: 1 });
    // A value whose issues are all resolved, and one already dropped, wait on nothing.
    expect(rows.map((row) => row.name)).not.toContain("League Cup");
    expect(rows.map((row) => row.name)).not.toContain("Pre-season Friendly");
  });

  it("filters by kind and pages with the total", async () => {
    expect((await list("?kind=manufacturer")).rows.map((row) => row.name)).toEqual(["Erreà"]);
    const page = await list("?limit=1&offset=1");
    expect(page.total).toBe(3);
    expect(page.rows.map((row) => row.name)).toEqual(["Erreà"]);
  });

  it("counts each view under the kind, and each kind under the view (ticket 47)", async () => {
    // The migrations seed mappings of their own, so the stored views are read from their lists.
    const mapped = (await list("?view=mapped&limit=1")).total;
    const mappedCompetitions = (await list("?view=mapped&kind=competition&limit=1")).total;
    const unmapped = await list();
    expect(unmapped.views).toEqual({ unmapped: 3, mapped, dropped: 1 });
    expect(unmapped.facets.kind).toEqual([
      { value: "competition", count: 2 },
      { value: "manufacturer", count: 1 },
    ]);
    // A kind narrows the views' counts, not its own list of kinds.
    const competitions = await list("?kind=competition");
    expect(competitions.views).toEqual({ unmapped: 2, mapped: mappedCompetitions, dropped: 1 });
    expect(competitions.facets.kind).toEqual(unmapped.facets.kind);
    const manufacturers = await list("?kind=manufacturer&view=dropped");
    expect(manufacturers.total).toBe(0);
    expect(manufacturers.views.dropped).toBe(0);
    expect(manufacturers.facets.kind).toEqual([{ value: "competition", count: 1 }]);
  });

  it("lists stored mappings with what they mean", async () => {
    // The migrations seed mappings of their own (UEFA competitions and more), with no pages.
    const { rows } = await list("?view=mapped&limit=100");
    expect(rows[0]?.key).toBe("c3");
    expect(rows.filter((row) => row.key === "c3" || row.key === "m2")).toEqual([
      {
        kind: "competition",
        key: "c3",
        name: "SPL",
        fkaId: "c3",
        pages: 2,
        openIssues: 0,
        mapsTo: { id: premiership, name: "Scottish Premiership" },
        dropped: false,
      },
      {
        kind: "manufacturer",
        key: "m2",
        name: null,
        fkaId: "m2",
        pages: 0,
        openIssues: 0,
        mapsTo: { id: macron, name: "Macron" },
        dropped: false,
      },
    ]);
  });

  it("lists dropped values apart, with nothing they map to", async () => {
    const { rows } = await list("?view=dropped");
    expect(rows).toEqual([
      expect.objectContaining({
        key: "name:pre-season friendly",
        name: "Pre-season Friendly",
        pages: 2,
        openIssues: 2,
        mapsTo: null,
        dropped: true,
      }),
    ]);
  });

  it("stores a mapping either with what it means or dropped, never neither", async () => {
    await expect(
      pool.query(
        `INSERT INTO external_ref (source, entity_kind, external_id, internal_id, dropped)
         VALUES ('fka', 'competition', 'c9', NULL, false)`,
      ),
    ).rejects.toThrow(/external_ref_dropped_check/);
    await expect(
      pool.query(
        `INSERT INTO external_ref (source, entity_kind, external_id, internal_id, dropped)
         VALUES ('fka', 'competition', 'c9', $1, true)`,
        [premiership],
      ),
    ).rejects.toThrow(/external_ref_dropped_check/);
  });

  it("writes no audit record for reading", async () => {
    await list();
    const audit = await get("/v1/admin/audit");
    expect(adminStaffAuditListSchema.parse(JSON.parse(audit.body)).total).toBe(0);
  });

  it("counts a page once, however many of its issues name the value", async () => {
    const page = await pool.query<{ source_url_id: string }>(
      "SELECT source_url_id FROM ingest_issue WHERE details->>'name' = 'Erreà' LIMIT 1",
    );
    await recordIssue(pool, {
      code: "unmapped_manufacturer",
      severity: "warning",
      stage: "validate",
      message: "Erreà is not mapped",
      sourceUrlId: page.rows[0]?.source_url_id ?? null,
      details: { name: "Erreà", fkaId: "m1" },
      fingerprint: "errea-again-on-the-same-page",
    });
    const errea = (await list("?kind=manufacturer")).rows[0];
    expect(errea).toMatchObject({ name: "Erreà", pages: 2, openIssues: 3 });
  });
});
