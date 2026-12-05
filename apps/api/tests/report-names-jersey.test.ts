import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminReportDrillSchema,
  adminReportTableSchema,
  collectionReportConversationResponseSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  league,
  resetDatabase,
  season,
  user,
  userJersey,
} from "@kit/db";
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

type Account = { id: string; email: string; token: string };

describe("A report filed from a foreign jersey names that jersey", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let reporter: Account;
  let owner: Account;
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

  async function saveJersey(of: Account, isPrivate = false): Promise<string> {
    const [row] = await db
      .insert(userJersey)
      .values({
        userId: of.id,
        clubId,
        seasonId,
        type: "away",
        size: "m",
        condition: 7,
        private: isPrivate,
      })
      .returning({ id: userJersey.id });
    return row?.id ?? "";
  }

  function report(about: Account, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: `/v1/moderation/peers/${about.id}/report`,
      headers: { authorization: `Bearer ${reporter.token}` },
      payload,
    });
  }

  async function filed(about: Account, payload: Record<string, unknown>): Promise<string> {
    const response = await report(about, payload);
    expect(response.statusCode, response.body).toBe(201);
    return collectionReportConversationResponseSchema.parse(JSON.parse(response.body)).reportId;
  }

  async function queue() {
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/reports",
      headers: { authorization: `Bearer ${staff.token}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return adminReportTableSchema.parse(JSON.parse(response.body)).rows;
  }

  async function reportCount(): Promise<number> {
    const { rows } = await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM moderation_report",
    );
    return rows[0]?.n ?? 0;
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

    staff = await register("jersey-report-staff@example.com");
    reporter = await register("jersey-report-reporter@example.com");
    owner = await register("jersey-report-owner@example.com");
    bystander = await register("jersey-report-bystander@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));

    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    const [lg] = await db
      .insert(league)
      .values({ countryId: dk?.id ?? "" })
      .returning({ id: league.id });
    const [cl] = await db
      .insert(club)
      .values({ countryId: dk?.id ?? "", kind: "club" })
      .returning({ id: club.id });
    await db.insert(catalogLabel).values({
      entityType: "club",
      entityId: cl?.id ?? "",
      locale: "en",
      kind: "label",
      text: "FC Copenhagen",
      source: "seed",
    });
    const [se] = await db
      .insert(season)
      .values({
        leagueId: lg?.id ?? "",
        label: "2024/25",
        startsOn: "2024-07-01",
        endsOn: "2025-06-30",
        calendarKind: "split_year",
      })
      .returning({ id: season.id });
    clubId = cl?.id ?? "";
    seasonId = se?.id ?? "";
  });

  beforeEach(async () => {
    await pool.query("DELETE FROM moderation_report");
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("stores the jersey and the queue shows its club, season and type", async () => {
    const jerseyId = await saveJersey(owner);
    const id = await filed(owner, { reason: "Fake", userJerseyId: jerseyId });

    const [row] = await queue();

    expect(row?.id).toBe(id);
    expect(row?.userJersey).toEqual({
      id: jerseyId,
      row: { id: jerseyId, clubLabel: "FC Copenhagen", seasonLabel: "2024/25", type: "away" },
    });
  });

  it("names no jersey for a report from a profile, as an older app sends it", async () => {
    await filed(owner, { reason: "Rude" });
    await filed(owner, {});

    expect((await queue()).map((row) => row.userJersey)).toEqual([null, null]);
  });

  it.each([
    ["another Collector's jersey", async () => saveJersey(bystander)],
    ["a Private jersey", async () => saveJersey(owner, true)],
    ["an unknown jersey", async () => "550e8400-e29b-41d4-a716-446655440099"],
  ])("refuses %s and stores nothing", async (_label, jersey) => {
    const response = await report(owner, { reason: "Fake", userJerseyId: await jersey() });

    expect(response.statusCode).toBe(400);
    expect(await reportCount()).toBe(0);
  });

  it("refuses a jersey id that is not an id", async () => {
    expect((await report(owner, { userJerseyId: "nope" })).statusCode).toBe(400);
    expect(await reportCount()).toBe(0);
  });

  it("keeps the report when the jersey is gone, and says so", async () => {
    const jerseyId = await saveJersey(owner);
    const id = await filed(owner, { userJerseyId: jerseyId });
    await pool.query("DELETE FROM user_jersey WHERE id = $1", [jerseyId]);

    const [row] = await queue();
    expect(row?.userJersey).toEqual({ id: jerseyId, row: null });

    const drill = await app.inject({
      method: "GET",
      url: `/v1/admin/reports/${id}`,
      headers: { authorization: `Bearer ${staff.token}` },
    });
    expect(drill.statusCode).toBe(200);
    expect(adminReportDrillSchema.parse(JSON.parse(drill.body)).report.userJersey).toEqual({
      id: jerseyId,
      row: null,
    });
  });

  it("names the jersey on the report drill too", async () => {
    const jerseyId = await saveJersey(owner);
    const id = await filed(owner, { userJerseyId: jerseyId });

    const drill = await app.inject({
      method: "GET",
      url: `/v1/admin/reports/${id}`,
      headers: { authorization: `Bearer ${staff.token}` },
    });

    expect(
      adminReportDrillSchema.parse(JSON.parse(drill.body)).report.userJersey?.row,
    ).toMatchObject({
      clubLabel: "FC Copenhagen",
    });
  });
});
