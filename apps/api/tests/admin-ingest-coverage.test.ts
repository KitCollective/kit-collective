import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminIngestCoverageDrillSchema,
  adminIngestCoverageListSchema,
  adminStaffAuditListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import { canonicalRequestString, signatureHeaderValue } from "@kit/ingest-core";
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
type Account = { id: string; token: string };

/** Staff sees master-data coverage per club in Admin (ticket 38). */
describe("Admin ingest coverage", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let inverness: string;
  let ross: string;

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
    const response = await get(`/v1/admin/ingest/coverage${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminIngestCoverageListSchema.parse(JSON.parse(response.body));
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
    const countryId = country.rows[0]?.id;
    const clubOf = async (name: string) => {
      const created = await pool.query<{ id: string }>(
        "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
        [countryId],
      );
      const id = created.rows[0]?.id ?? "";
      await pool.query(
        `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
         VALUES ('club', $1, 'en', 'label', $2)`,
        [id, name],
      );
      return id;
    };
    inverness = await clubOf("Inverness Caledonian Thistle");
    ross = await clubOf("Ross County");

    const orgSeason = async (label: string) => {
      const created = await pool.query<{ id: string }>(
        `INSERT INTO organization_season (organization_id, season_id)
         SELECT $1, id FROM canonical_season WHERE label = $2 RETURNING id`,
        [inverness, label],
      );
      return created.rows[0]?.id ?? "";
    };
    const first = await orgSeason("2010/11");
    const second = await orgSeason("2011/12");

    const league = await pool.query<{ id: string }>(
      "INSERT INTO league (country_id) VALUES ($1) RETURNING id",
      [countryId],
    );
    const legacySeason = await pool.query<{ id: string }>(
      `INSERT INTO season (league_id, label, starts_on, ends_on, calendar_kind)
       VALUES ($1, '2010/11', '2010-07-01', '2011-06-30', 'split_year') RETURNING id`,
      [league.rows[0]?.id],
    );
    const kit = await pool.query<{ id: string }>(
      `INSERT INTO kit (club_id, season_id, type, organization_season_id, ordinal)
       VALUES ($1, $2, 'away', $3, 1) RETURNING id`,
      [inverness, legacySeason.rows[0]?.id, first],
    );
    const kitId = kit.rows[0]?.id ?? "";

    // Three kit pages: one linked to a kit with a stored image, one that failed, one waiting.
    const pages: Array<[string, string, string, string, string | null]> = [
      ["343176", "fetched", "kit_linked", first, kitId],
      ["343177", "failed", "season_matched", first, null],
      ["343178", "new", "season_matched", second, null],
    ];
    for (const [fkaId, status, match, organizationSeasonId, linkedKit] of pages) {
      const su = await pool.query<{ id: string }>(
        `INSERT INTO source_url (source, external_id, url, slug, slug_stem, item_kind, status)
         VALUES ('fka', $1, $2, $3, $3, 'kit', $4) RETURNING id`,
        [
          fkaId,
          `https://www.footballkitarchive.com/inverness-kit-${fkaId}/`,
          `inverness-kit-${fkaId}`,
          status,
        ],
      );
      await pool.query(
        `INSERT INTO source_url_match (source_url_id, organization_id, organization_season_id, kit_id,
           match_status, match_method)
         VALUES ($1, $2, $3, $4, $5, 'csv_import')`,
        [su.rows[0]?.id, inverness, organizationSeasonId, linkedKit, match],
      );
      if (linkedKit) {
        await pool.query(
          `INSERT INTO kit_image (kit_id, role, sort_order, source_image_url, source_url_id, object_key)
           VALUES ($1, 'primary', 0, 'https://www.footballkitarchive.com/cdn/a.png', $2, 'kits/a.png')`,
          [linkedKit, su.rows[0]?.id],
        );
      }
    }

    // Ross County: one kit in master data whose image is known but not fetched yet.
    const rossSeason = await pool.query<{ id: string }>(
      `INSERT INTO organization_season (organization_id, season_id)
       SELECT $1, id FROM canonical_season WHERE label = '2010/11' RETURNING id`,
      [ross],
    );
    const rossKit = await pool.query<{ id: string }>(
      `INSERT INTO kit (club_id, season_id, type, organization_season_id, ordinal)
       VALUES ($1, $2, 'home', $3, 1) RETURNING id`,
      [ross, legacySeason.rows[0]?.id, rossSeason.rows[0]?.id],
    );
    await pool.query(
      `INSERT INTO kit_image (kit_id, role, sort_order, source_image_url)
       VALUES ($1, 'primary', 0, 'https://www.footballkitarchive.com/cdn/ross.png')`,
      [rossKit.rows[0]?.id],
    );

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      rawBody: true,
    });
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    staff = await register("coverage-staff@example.com");
    collector = await register("coverage-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, and a bad filter or id", async () => {
    expect((await get("/v1/admin/ingest/coverage", null)).statusCode).toBe(401);
    expect((await get("/v1/admin/ingest/coverage", collector)).statusCode).toBe(403);
    expect((await get(`/v1/admin/ingest/coverage/${inverness}`, collector)).statusCode).toBe(403);
    expect((await get("/v1/admin/ingest/coverage?status=perfect")).statusCode).toBe(400);
    expect((await get("/v1/admin/ingest/coverage?seasonFrom=someday")).statusCode).toBe(400);
    expect((await get("/v1/admin/ingest/coverage/not-a-uuid")).statusCode).toBe(400);
    expect(
      (await get("/v1/admin/ingest/coverage/00000000-0000-4000-8000-000000000038")).statusCode,
    ).toBe(404);
  });

  it("lists each club with kits found, ingested and with an image, by name", async () => {
    const { rows, total } = await list();
    expect(total).toBe(2);
    expect(rows.map((row) => row.name)).toEqual(["Inverness Caledonian Thistle", "Ross County"]);
    expect(rows[0]).toMatchObject({
      organizationId: inverness,
      kind: "club",
      countryIso: "GB-SCT",
      kitsFound: 3,
      kitsIngested: 1,
      kitsWithImage: 1,
      kitsInMasterData: 1,
      pagesFailed: 1,
      pagesWaiting: 1,
      seasonsMissing: ["2010/11", "2011/12"],
    });
    expect(rows[1]).toMatchObject({ organizationId: ross, kitsFound: 0, kitsWithImage: 0 });
  });

  it("filters by status, kind, country and season range, and pages with the total", async () => {
    expect((await list("?status=missing")).rows.map((row) => row.organizationId)).toEqual([
      inverness,
    ]);
    expect((await list("?status=failed")).total).toBe(1);
    expect((await list("?status=complete")).total).toBe(0);
    expect((await list("?kind=national_team")).total).toBe(0);
    expect((await list("?country=gb-sct")).total).toBe(2);
    expect((await list("?country=DK")).total).toBe(0);

    const later = (await list("?seasonFrom=2011/12")).rows.find(
      (row) => row.organizationId === inverness,
    );
    expect(later).toMatchObject({ kitsFound: 1, kitsIngested: 0, kitsWithImage: 0 });

    const page = await list("?limit=1&offset=1");
    expect(page.total).toBe(2);
    expect(page.rows.map((row) => row.organizationId)).toEqual([ross]);
    const past = await list("?limit=1&offset=5");
    expect(past.rows).toEqual([]);
    expect(past.total).toBe(2);
  });

  it("counts every club and each filter's values without itself (ticket 47)", async () => {
    const all = await list();
    expect(all.totalAll).toBe(2);
    // A club can both miss kits and have failed pages; each value counts the clubs it holds.
    expect(all.facets.status).toEqual([
      { value: "failed", count: 1 },
      { value: "missing", count: 1 },
    ]);
    expect(all.facets.kind).toEqual([{ value: "club", count: 2 }]);
    // The country has no name in the catalog: the code stands for it.
    expect(all.facets.country).toEqual([{ value: "GB-SCT", label: null, count: 2 }]);

    const failed = await list("?status=failed");
    expect(failed.total).toBe(1);
    expect(failed.totalAll).toBe(2);
    expect(failed.facets.status).toEqual(all.facets.status);
    expect(failed.facets.kind).toEqual([{ value: "club", count: 1 }]);
    expect(failed.facets.country).toEqual([{ value: "GB-SCT", label: null, count: 1 }]);
    // Kind and country count their values without themselves too, and the total of all ignores
    // every filter.
    const national = await list("?kind=national_team");
    expect(national.total).toBe(0);
    expect(national.totalAll).toBe(2);
    expect(national.facets.kind).toEqual([{ value: "club", count: 2 }]);
    expect(national.facets.status).toEqual([]);
    const norway = await list("?country=NO");
    expect(norway.total).toBe(0);
    expect(norway.totalAll).toBe(2);
    expect(norway.facets.country).toEqual([{ value: "GB-SCT", label: null, count: 2 }]);
    expect(norway.facets.kind).toEqual([]);
    // The season range narrows everything, the totals too.
    expect((await list("?seasonFrom=2011/12&status=complete")).facets.status).toEqual([
      { value: "missing", count: 1 },
    ]);
  });

  it("reads one club's seasons with the same counts", async () => {
    const response = await get(`/v1/admin/ingest/coverage/${inverness}`);
    expect(response.statusCode, response.body).toBe(200);
    const drill = adminIngestCoverageDrillSchema.parse(JSON.parse(response.body));
    expect(drill.organization).toEqual({
      id: inverness,
      kind: "club",
      name: "Inverness Caledonian Thistle",
      countryIso: "GB-SCT",
    });
    expect(drill.seasons.map((season) => season.season)).toEqual(["2010/11", "2011/12"]);
    expect(drill.seasons[0]).toMatchObject({
      kitsFound: 2,
      kitsIngested: 1,
      kitsWithImage: 1,
      kitsInMasterData: 1,
      pagesFailed: 1,
    });
    expect(drill.seasons[1]).toMatchObject({ kitsFound: 1, kitsIngested: 0, kitsWithImage: 0 });
  });

  it("counts a kit without a fetched image as in master data but not ingested or with an image", async () => {
    const rossRow = (await list()).rows.find((row) => row.organizationId === ross);
    expect(rossRow).toMatchObject({
      kitsFound: 0,
      kitsIngested: 0,
      kitsWithImage: 0,
      kitsInMasterData: 1,
    });
    const drill = adminIngestCoverageDrillSchema.parse(
      JSON.parse((await get(`/v1/admin/ingest/coverage/${ross}`)).body),
    );
    expect(drill.seasons).toEqual([
      expect.objectContaining({
        season: "2010/11",
        kitsInMasterData: 1,
        kitsIngested: 0,
        kitsWithImage: 0,
      }),
    ]);
  });

  it("leaves the signed API's club overview as it was, and writes no audit record", async () => {
    const url = "/v1/ingest/clubs";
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
    const [row] = JSON.parse(response.body);
    expect(Object.keys(row).sort()).toEqual(
      [
        "organizationId",
        "kind",
        "name",
        "countryIso",
        "kitsInMasterData",
        "urlsExpected",
        "urlsFetched",
        "urlsValidated",
        "urlsFailed",
        "urlsPending",
        "lastScrapedAt",
        "seasonsMissing",
      ].sort(),
    );
    const audit = await get("/v1/admin/audit");
    expect(adminStaffAuditListSchema.parse(JSON.parse(audit.body)).total).toBe(0);
  });
});
