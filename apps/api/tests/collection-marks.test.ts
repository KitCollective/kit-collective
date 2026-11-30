import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectionJerseysSchema, identitySessionSchema } from "@kit/api-contract";
import {
  catalogLabel,
  catalogMark,
  club,
  country,
  createDb,
  league,
  resetDatabase,
  season,
  teamSeason,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { OBJECT_STORE } from "../dist/collection/collection.service.js";
import type { ObjectStoreAdapter } from "../dist/collection/object-store.js";
import { clearAuthThrottleHits } from "./helpers/auth-throttle.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAUGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";

const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

async function register(app: NestFastifyApplication, email: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/identity/register",
    payload: { email, password: "password123" },
  });
  return identitySessionSchema.parse(JSON.parse(response.body));
}

async function insertClubSeason() {
  const { db, pool } = createDb(DATABASE_URL);
  const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
  const [superliga] = await db
    .insert(league)
    .values({ countryId: dk!.id })
    .returning({ id: league.id });
  const [fck] = await db
    .insert(club)
    .values({ countryId: dk!.id, kind: "club" })
    .returning({ id: club.id });
  const [year] = await db
    .insert(season)
    .values({
      leagueId: superliga!.id,
      label: "2023/24",
      startsOn: "2023-07-01",
      endsOn: "2024-06-30",
      calendarKind: "split_year",
    })
    .returning({ id: season.id });
  await db.insert(teamSeason).values({ clubId: fck!.id, seasonId: year!.id });
  await db.insert(catalogLabel).values(
    (
      [
        ["country", dk!.id, "Danmark"],
        ["league", superliga!.id, "Superligaen"],
        ["club", fck!.id, "F.C. København"],
      ] as const
    ).map(([entityType, entityId, text]) => ({
      entityType,
      entityId,
      locale: "da" as const,
      kind: "label" as const,
      text,
      source: "seed" as const,
    })),
  );
  await pool.end();
  return { clubId: fck!.id, seasonId: year!.id };
}

async function insertClubMark(clubId: string, visibility: "public" | "admin_only") {
  const { db, pool } = createDb(DATABASE_URL);
  await db.insert(catalogMark).values({
    entityType: "club",
    entityId: clubId,
    objectKey: `club/test/${clubId}`,
    visibility,
  });
  await pool.end();
}

describe("club marks on the collector's own jersey list", () => {
  let app: NestFastifyApplication;
  let authorization: string;
  let fixture: { clubId: string; seasonId: string };

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_ACCESS_SECRET = "test-access-secret";
    process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  beforeEach(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    await clearAuthThrottleHits();
    const session = await register(app, "marks@example.com");
    authorization = `Bearer ${session.accessToken}`;
    fixture = await insertClubSeason();
    const saved = await app.inject({
      method: "POST",
      url: "/v1/collection/jerseys/save",
      headers: { authorization, "accept-language": "da" },
      payload: {
        ...fixture,
        type: "home",
        size: "m",
        condition: "used",
        photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
      },
    });
    expect(saved.statusCode).toBe(201);
    await app
      .get<ObjectStoreAdapter>(OBJECT_STORE)
      .putObject(`club/test/${fixture.clubId}`, PNG_BYTES);
  });

  afterAll(async () => {
    await app.close();
  });

  async function ownJersey() {
    const response = await app.inject({
      method: "GET",
      url: "/v1/collection/jerseys",
      headers: { authorization },
    });
    expect(response.statusCode).toBe(200);
    return collectionJerseysSchema.parse(JSON.parse(response.body)).jerseys[0]!;
  }

  function getMark(url: string, headers: Record<string, string> = { authorization }) {
    return app.inject({ method: "GET", url, headers });
  }

  it("carries a mark URL that serves the bytes", async () => {
    await insertClubMark(fixture.clubId, "public");

    const { markUrl } = await ownJersey();

    expect(markUrl).toBe(`/v1/collection/marks/club/${fixture.clubId}`);
    const mark = await getMark(markUrl!);
    expect(mark.statusCode).toBe(200);
    expect(mark.headers["content-type"]).toBe("image/png");
    expect(mark.rawPayload).toEqual(Buffer.from(PNG_BYTES));
  });

  it("carries no mark URL when there is no mark", async () => {
    expect(await ownJersey()).not.toHaveProperty("markUrl");
    expect((await getMark(`/v1/collection/marks/club/${fixture.clubId}`)).statusCode).toBe(404);
  });

  it("hides an admin-only mark from the list and the bytes", async () => {
    await insertClubMark(fixture.clubId, "admin_only");

    expect(await ownJersey()).not.toHaveProperty("markUrl");
    expect((await getMark(`/v1/collection/marks/club/${fixture.clubId}`)).statusCode).toBe(404);
  });

  it("requires a signed-in Collector", async () => {
    await insertClubMark(fixture.clubId, "public");

    const response = await getMark(`/v1/collection/marks/club/${fixture.clubId}`, {});

    expect(response.statusCode).toBe(401);
  });

  async function insertLeagueMark(visibility: "public" | "admin_only") {
    const { db, pool } = createDb(DATABASE_URL);
    const [row] = await db.select({ id: league.id }).from(league).limit(1);
    await db.insert(catalogMark).values({
      entityType: "league",
      entityId: row!.id,
      objectKey: `club/test/${fixture.clubId}`,
      visibility,
    });
    await pool.end();
    return `/v1/collection/marks/league/${row!.id}`;
  }

  it("serves a league mark the same way as a club mark", async () => {
    const mark = await getMark(await insertLeagueMark("public"));

    expect(mark.statusCode).toBe(200);
    expect(mark.headers["content-type"]).toBe("image/png");
    expect(mark.rawPayload).toEqual(Buffer.from(PNG_BYTES));
  });

  it("hides an admin-only league mark", async () => {
    expect((await getMark(await insertLeagueMark("admin_only"))).statusCode).toBe(404);
  });

  it("does not serve honour marks, or a malformed id", async () => {
    const honourId = "00000000-0000-4000-8000-00000000000a";
    const { db, pool } = createDb(DATABASE_URL);
    await db.insert(catalogMark).values({
      entityType: "honour",
      entityId: honourId,
      objectKey: `club/test/${fixture.clubId}`,
      visibility: "public",
    });
    await db.delete(catalogMark).where(eq(catalogMark.entityType, "club"));
    await pool.end();

    expect((await getMark(`/v1/collection/marks/honour/${honourId}`)).statusCode).toBe(404);
    expect((await getMark("/v1/collection/marks/club/not-an-id")).statusCode).toBe(404);
  });
});
