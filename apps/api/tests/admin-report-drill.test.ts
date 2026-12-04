import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminReportDrillSchema,
  collectionReportConversationResponseSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { club, country, createDb, league, resetDatabase, season, user, userJersey } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const UNKNOWN_ID = "550e8400-e29b-41d4-a716-446655440099";

type Account = { id: string; email: string; token: string };

describe("Staff reads one report with what it needs to decide it", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let reporter: Account;
  let otherReporter: Account;
  let reported: Account;
  let bystander: Account;
  let clubId: string;
  let seasonId: string;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  async function fileReport(from: Account, about: Account, reason: string): Promise<string> {
    const response = await app.inject({
      method: "POST",
      url: `/v1/moderation/peers/${about.id}/report`,
      headers: { authorization: `Bearer ${from.token}` },
      payload: { reason },
    });
    expect(response.statusCode, response.body).toBe(201);
    return collectionReportConversationResponseSchema.parse(JSON.parse(response.body)).reportId;
  }

  function readDrill(id: string, as: Account = staff) {
    return app.inject({
      method: "GET",
      url: `/v1/admin/reports/${id}`,
      headers: { authorization: `Bearer ${as.token}` },
    });
  }

  async function drill(id: string) {
    const response = await readDrill(id);
    expect(response.statusCode, response.body).toBe(200);
    return adminReportDrillSchema.parse(JSON.parse(response.body));
  }

  async function saveJersey(owner: Account, isPrivate: boolean, type: "home" | "away") {
    const [row] = await db
      .insert(userJersey)
      .values({
        userId: owner.id,
        clubId,
        seasonId,
        type,
        size: "m",
        condition: 7,
        private: isPrivate,
      })
      .returning({ id: userJersey.id });
    return row?.id ?? "";
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("drill-staff@example.com");
    reporter = await register("drill-reporter@example.com");
    otherReporter = await register("drill-other@example.com");
    reported = await register("drill-reported@example.com");
    bystander = await register("drill-bystander@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));

    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    const [insertedLeague] = await db
      .insert(league)
      .values({ countryId: dk?.id ?? "" })
      .returning({ id: league.id });
    const [insertedClub] = await db
      .insert(club)
      .values({ countryId: dk?.id ?? "", kind: "club" })
      .returning({ id: club.id });
    const [insertedSeason] = await db
      .insert(season)
      .values({
        leagueId: insertedLeague?.id ?? "",
        label: "2024/25",
        startsOn: "2024-07-01",
        endsOn: "2025-06-30",
        calendarKind: "split_year",
      })
      .returning({ id: season.id });
    clubId = insertedClub?.id ?? "";
    seasonId = insertedSeason?.id ?? "";
  });

  beforeEach(async () => {
    await pool.query("DELETE FROM moderation_report");
    await pool.query("DELETE FROM user_jersey");
    await db
      .update(user)
      .set({
        aboutMe: "Collects Danish shirts",
        city: "Aarhus",
        showCity: true,
        phone: "+4512345678",
      })
      .where(eq(user.id, reported.id));
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("refuses without a session and for a Collector, and knows only real reports", async () => {
    const id = await fileReport(reporter, reported, "Rude");
    expect((await app.inject({ method: "GET", url: `/v1/admin/reports/${id}` })).statusCode).toBe(
      401,
    );
    expect((await readDrill(id, reporter)).statusCode).toBe(403);
    expect((await readDrill("not-a-uuid")).statusCode).toBe(400);
    expect((await readDrill(UNKNOWN_ID)).statusCode).toBe(404);
  });

  it("has the report itself", async () => {
    const id = await fileReport(reporter, reported, "Selling fakes");

    const { report } = await drill(id);

    expect(report).toMatchObject({
      id,
      reason: "Selling fakes",
      status: "open",
      reporter: { id: reporter.id },
      reported: { id: reported.id },
    });
  });

  it("shows the reported Collector as other Collectors see them, without e-mail or phone", async () => {
    const id = await fileReport(reporter, reported, "Rude");

    const response = await readDrill(id);
    const { reported: facts } = adminReportDrillSchema.parse(JSON.parse(response.body));

    expect(facts).toEqual({
      id: reported.id,
      handle: facts?.handle,
      aboutMe: "Collects Danish shirts",
      countryLabel: null,
      city: "Aarhus",
      avatarPath: null,
      suspended: null,
    });
    expect(facts?.handle).not.toBe("");
    const reportedPart = JSON.stringify(JSON.parse(response.body).reported);
    expect(reportedPart).not.toContain(reported.email);
    expect(response.body).not.toContain("+4512345678");
  });

  it("leaves out the city when the Collector does not show it", async () => {
    await db.update(user).set({ showCity: false }).where(eq(user.id, reported.id));
    const id = await fileReport(reporter, reported, "Rude");

    expect((await drill(id)).reported?.city).toBeNull();
  });

  it("lists the UserJerseys other Collectors can see, not Private ones", async () => {
    const shown = await saveJersey(reported, false, "home");
    await saveJersey(reported, true, "away");
    await saveJersey(bystander, false, "away");
    const id = await fileReport(reporter, reported, "Rude");

    const { jerseys } = await drill(id);

    expect(jerseys.total).toBe(1);
    expect(jerseys.rows.map((row) => row.id)).toEqual([shown]);
  });

  it("lists earlier reports about the same Collector, newest first, with their status", async () => {
    const first = await fileReport(otherReporter, reported, "First");
    const second = await fileReport(reporter, reported, "Second");
    await fileReport(reporter, bystander, "About someone else");
    const closed = await app.inject({
      method: "POST",
      url: `/v1/admin/reports/${first}/close`,
      headers: { authorization: `Bearer ${staff.token}` },
      payload: { outcome: "dismissed", note: "Fine" },
    });
    expect(closed.statusCode).toBe(200);
    const current = await fileReport(reporter, reported, "Current");

    const { earlierReports } = await drill(current);

    expect(earlierReports.total).toBe(2);
    expect(earlierReports.rows.map((row) => [row.id, row.status])).toEqual([
      [second, "open"],
      [first, "dismissed"],
    ]);
  });

  it("reads a report whose reported Collector deleted their account", async () => {
    const gone = await register("drill-gone@example.com");
    const earlier = await fileReport(reporter, gone, "Earlier");
    const id = await fileReport(otherReporter, gone, "Before they left");
    const deleted = await app.inject({
      method: "DELETE",
      url: "/v1/identity/me",
      headers: { authorization: `Bearer ${gone.token}` },
    });
    expect(deleted.statusCode).toBe(204);

    const result = await drill(id);

    expect(result.report.reported).toEqual({ id: gone.id, email: null, handle: null });
    expect(result.reported).toBeNull();
    expect(result.jerseys).toEqual({ total: 0, rows: [] });
    expect(result.earlierReports.rows.map((row) => row.id)).toEqual([earlier]);
  });

  it("reads a report whose reporter deleted their account", async () => {
    const gone = await register("drill-gone-reporter@example.com");
    const id = await fileReport(gone, reported, "Before I left");
    await app.inject({
      method: "DELETE",
      url: "/v1/identity/me",
      headers: { authorization: `Bearer ${gone.token}` },
    });

    const result = await drill(id);

    expect(result.report.reporter).toEqual({ id: gone.id, email: null, handle: null });
    expect(result.reported?.id).toBe(reported.id);
  });

  it("has no earlier reports when this is the first one", async () => {
    const id = await fileReport(reporter, reported, "Only");

    expect((await drill(id)).earlierReports).toEqual({ total: 0, rows: [] });
  });
});
