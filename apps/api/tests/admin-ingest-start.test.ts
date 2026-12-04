import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminIngestJobListSchema,
  adminIngestJobRowSchema,
  adminIngestOrganizationListSchema,
  adminIngestStartPreviewSchema,
  adminStaffAuditListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
import { parseFkaUrl, upsertSourceUrl, upsertSourceUrlMatch } from "@kit/ingest";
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
const URLS = [
  "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-away-kit-343176/",
  "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-home-kit-78241/",
];

type Account = { id: string; token: string };

/** Staff starts an ingest job for clubs or a season range from Admin (ticket 36). */
describe("Admin starts an ingest job", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let inverness: string;
  let empty: string;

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
  const start = (payload: unknown, who: Account | null = staff) =>
    app.inject({
      method: "POST",
      url: "/v1/admin/ingest/jobs",
      headers: { ...as(who), "content-type": "application/json" },
      payload: JSON.stringify(payload),
    });

  async function jobCount(): Promise<number> {
    return adminIngestJobListSchema.parse(JSON.parse((await get("/v1/admin/ingest/jobs")).body))
      .total;
  }

  async function auditRows() {
    const response = await get("/v1/admin/audit?action=ingest_job.started");
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  async function club(name: string): Promise<string> {
    const country = await pool.query<{ id: string }>(
      "SELECT id FROM country WHERE iso3166 = 'GB-SCT'",
    );
    const created = await pool.query<{ id: string }>(
      "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
      [country.rows[0]?.id],
    );
    const id = created.rows[0]?.id ?? "";
    await pool.query(
      `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
       VALUES ('club', $1, 'en', 'label', $2)`,
      [id, name],
    );
    return id;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.INGEST_MONTHLY_CREDIT_BUDGET = "3000";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));
    await pool.query("INSERT INTO country (iso3166) VALUES ('GB-SCT')");
    inverness = await club("Inverness Caledonian Thistle");
    empty = await club("Ross County");
    const season = await pool.query<{ id: string }>(
      "SELECT id FROM canonical_season WHERE label = '2010/11'",
    );
    const orgSeason = await pool.query<{ id: string }>(
      "INSERT INTO organization_season (organization_id, season_id) VALUES ($1, $2) RETURNING id",
      [inverness, season.rows[0]?.id],
    );
    for (const [index, url] of URLS.entries()) {
      const facts = parseFkaUrl(url);
      if (!facts) throw new Error("fixture url");
      const sourceUrlId = await upsertSourceUrl(pool, facts);
      await upsertSourceUrlMatch(pool, {
        sourceUrlId,
        organizationId: inverness,
        organizationSeasonId: orgSeason.rows[0]?.id ?? "",
        kitId: null,
        matchStatus: "season_matched",
        matchMethod: "csv_import",
        expectedSeasonLabel: "2010/11",
        expectedType: index === 0 ? "away" : "home",
        expectedGkSlot: 0,
        expectedVariantSlug: "",
        expectedOrdinal: 1,
      });
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      rawBody: true,
    });
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    staff = await register("start-staff@example.com");
    collector = await register("start-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, and a bad request", async () => {
    const scope = { kind: "clubs", orgIds: [inverness] };
    expect((await start({ scope }, null)).statusCode).toBe(401);
    expect((await start({ scope }, collector)).statusCode).toBe(403);
    expect((await get("/v1/admin/ingest/organizations?q=inv", null)).statusCode).toBe(401);
    expect((await get("/v1/admin/ingest/organizations?q=inv", collector)).statusCode).toBe(403);
    expect((await get("/v1/admin/ingest/organizations?q=")).statusCode).toBe(400);
    for (const payload of [
      {},
      { scope: { kind: "clubs", orgIds: [] } },
      { scope: { kind: "clubs", orgIds: ["not-a-uuid"] } },
      { scope, maxCredits: 0 },
      { scope: { kind: "url", url: URLS[0] } },
      { scope: { kind: "season_range", from: "2010/11" } },
      { scope: { kind: "season_range", from: "someday", to: "2011/12" } },
    ]) {
      expect((await start(payload)).statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(await jobCount()).toBe(0);
    expect(await auditRows()).toEqual([]);
  });

  it("finds clubs and national teams by name", async () => {
    const found = adminIngestOrganizationListSchema.parse(
      JSON.parse((await get("/v1/admin/ingest/organizations?q=INVER")).body),
    );
    expect(found.rows).toEqual([
      { id: inverness, kind: "club", name: "Inverness Caledonian Thistle", countryIso: "GB-SCT" },
    ]);
    const wildcard = adminIngestOrganizationListSchema.parse(
      JSON.parse((await get("/v1/admin/ingest/organizations?q=%25")).body),
    );
    expect(wildcard.rows).toEqual([]);
  });

  it("answers a dry run's pages and credits against the budget, and creates nothing", async () => {
    const response = await start({ scope: { kind: "clubs", orgIds: [inverness] }, dryRun: true });
    expect(response.statusCode, response.body).toBe(200);
    expect(adminIngestStartPreviewSchema.parse(JSON.parse(response.body))).toEqual({
      pages: 2,
      creditsEstimated: 2,
      maxCredits: null,
      creditsRemainingThisMonth: 3000,
      refusal: null,
    });
    const range = adminIngestStartPreviewSchema.parse(
      JSON.parse(
        (
          await start({
            scope: { kind: "season_range", from: "2009/10", to: "2010/11" },
            dryRun: true,
          })
        ).body,
      ),
    );
    expect(range.pages).toBe(2);
    const none = adminIngestStartPreviewSchema.parse(
      JSON.parse((await start({ scope: { kind: "clubs", orgIds: [empty] }, dryRun: true })).body),
    );
    expect(none).toMatchObject({
      pages: 0,
      refusal: "No page in this scope is waiting to be fetched.",
    });
    expect(await jobCount()).toBe(0);
    expect(await auditRows()).toEqual([]);
  });

  it("refuses a start over the job's cap or the month's budget, naming the numbers", async () => {
    const scope = { kind: "clubs", orgIds: [inverness] };
    const preview = adminIngestStartPreviewSchema.parse(
      JSON.parse((await start({ scope, maxCredits: 1, dryRun: true })).body),
    );
    expect(preview.refusal).toBe("This job needs 2 credits; its cap is 1.");

    const capped = await start({ scope, maxCredits: 1 });
    expect(capped.statusCode).toBe(422);
    expect(JSON.parse(capped.body).message).toBe("This job needs 2 credits; its cap is 1.");

    process.env.INGEST_MONTHLY_CREDIT_BUDGET = "1";
    try {
      const overBudget = await start({ scope });
      expect(overBudget.statusCode).toBe(422);
      expect(JSON.parse(overBudget.body).message).toBe(
        "This job needs 2 credits; 1 remain this month.",
      );
    } finally {
      process.env.INGEST_MONTHLY_CREDIT_BUDGET = "3000";
    }
    expect(await jobCount()).toBe(0);
    expect(await auditRows()).toEqual([]);
  });

  it("refuses a scope with no page waiting, and creates nothing", async () => {
    expect((await start({ scope: { kind: "clubs", orgIds: [empty] } })).statusCode).toBe(400);
    expect(await jobCount()).toBe(0);
  });

  it("starts the job as the Staff account and records it", async () => {
    const response = await start({ scope: { kind: "clubs", orgIds: [inverness] }, maxCredits: 5 });
    expect(response.statusCode, response.body).toBe(201);
    const job = adminIngestJobRowSchema.parse(JSON.parse(response.body));
    expect(job).toMatchObject({
      scope: { kind: "clubs", orgIds: [inverness] },
      mode: "fetch",
      status: "queued",
      itemTotal: 2,
      maxCredits: 5,
      requestedBy: staff.id,
      requestedByEmail: "start-staff@example.com",
    });
    expect(await jobCount()).toBe(1);

    const [record] = await auditRows();
    expect(record).toMatchObject({
      actor: { id: staff.id },
      action: "ingest_job.started",
      target: { type: "ingest_job", id: job.id },
      before: null,
      after: {
        scope: "clubs",
        organizations: 1,
        seasonFrom: null,
        seasonTo: null,
        mode: "fetch",
        maxCredits: 5,
        pages: 2,
        creditsEstimated: 2,
      },
    });
  });
});
