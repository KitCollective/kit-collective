import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminStamdataListSchema, identitySessionSchema } from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  league,
  player,
  playerClubSeason,
  resetDatabase,
  season,
  teamSeason,
  user,
} from "@kit/db";
import type { LabelKind, LabelLocale } from "@kit/domain";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { DB } from "../dist/db/db.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const FILLERS = 120;
const LISTED = FILLERS + 3;

type ListType = "club" | "league" | "player";
type Label = { text: string; locale?: LabelLocale; kind?: LabelKind };

describe("Master data lists page in the database", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let token: string;
  let denmark: string;
  let norway: string;
  let seasonId: string;
  let leagueId: string;

  const get = (query: string) =>
    app.inject({
      method: "GET",
      url: `/v1/admin/catalog/stamdata?${query}`,
      headers: { authorization: `Bearer ${token}` },
    });

  async function list(query: string) {
    const response = await get(query);
    expect(response.statusCode, response.body).toBe(200);
    return adminStamdataListSchema.parse(JSON.parse(response.body));
  }

  const labels = async (query: string) => (await list(query)).rows.map((row) => row.label);

  async function label(entityType: "country" | ListType, entityId: string, texts: Label[]) {
    await db.insert(catalogLabel).values(
      texts.map(({ text, locale = "en", kind = "label" }) => ({
        entityType,
        entityId,
        locale,
        kind,
        text,
        source: "seed" as const,
      })),
    );
  }

  async function insertRow(type: ListType, countryId: string) {
    if (type === "club") {
      return db.insert(club).values({ countryId }).returning({ id: club.id });
    }
    if (type === "league") {
      return db.insert(league).values({ countryId }).returning({ id: league.id });
    }
    return db.insert(player).values({ primaryCountryId: countryId }).returning({ id: player.id });
  }

  async function insert(type: ListType, countryId: string, texts: Label[]): Promise<string> {
    const [row] = await insertRow(type, countryId);
    if (!row) {
      throw new Error(`expected a ${type}`);
    }
    if (texts.length > 0) {
      await label(type, row.id, texts);
    }
    return row.id;
  }

  async function insertCountry(iso3166: string, text: string): Promise<string> {
    const [row] = await db.insert(country).values({ iso3166 }).returning();
    if (!row) {
      throw new Error("expected a country");
    }
    await label("country", row.id, [{ text }]);
    return row.id;
  }

  /** The statements on the catalog behind one list request, and the most rows one of them answers. */
  async function measure(query: string) {
    const spy = vi.spyOn(app.get(DB).$client, "query");
    try {
      await list(query);
      const answers = await Promise.all(
        spy.mock.calls.map(async (call, index) => ({
          statement: JSON.stringify(call[0]),
          rows: Object(await spy.mock.results[index]?.value).rows,
        })),
      );
      const catalog = answers.filter(({ statement }) => statement.includes("catalog_label"));
      return {
        statements: catalog.length,
        mostRows: Math.max(...catalog.map(({ rows }) => rows.length)),
      };
    } finally {
      spy.mockRestore();
    }
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    ({ db, pool } = createDb(DATABASE_URL));
    const registered = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: "master-data-staff@example.com", password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(registered.body));
    token = session.accessToken;
    await db.update(user).set({ role: "admin" }).where(eq(user.id, session.user.id));

    denmark = await insertCountry("DK", "Testmark");
    norway = await insertCountry("NO", "Testway");

    for (const type of ["club", "league", "player"] as const) {
      // One shared label: the order must not depend on the label alone.
      for (let index = 0; index < FILLERS; index += 1) {
        await insert(type, denmark, [{ text: `Filler ${type}` }]);
      }
      await insert(type, norway, [
        { text: `Aa first ${type}` },
        { text: `Zz mul ${type}`, locale: "mul" },
        { text: `Aa first ${type} nickname`, kind: "alias" },
      ]);
      await insert(type, norway, [{ text: `Mul only ${type}`, locale: "mul" }]);
      // Not listed: no English or language-neutral label.
      await insert(type, norway, [{ text: "" }]);
      await insert(type, norway, [{ text: `Hidden danish ${type}`, locale: "da" }]);
      await insert(type, norway, [{ text: `Hidden alias ${type}`, kind: "alias" }]);
      await insert(type, norway, []);
    }

    leagueId = await insert("league", norway, [{ text: "Linked league" }]);
    const [insertedSeason] = await db
      .insert(season)
      .values({
        leagueId,
        label: "2023/24",
        startsOn: "2023-07-01",
        endsOn: "2024-06-30",
        calendarKind: "split_year",
      })
      .returning();
    if (!insertedSeason) {
      throw new Error("expected a season");
    }
    seasonId = insertedSeason.id;
    const clubId = await insert("club", norway, [{ text: "Linked club" }]);
    const playerId = await insert("player", norway, [{ text: "Linked player" }]);
    await db.insert(teamSeason).values({ clubId, seasonId });
    await db.insert(playerClubSeason).values({ playerId, clubId, seasonId });
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  describe.each(["club", "league", "player"] as const)("%s", (type) => {
    it("answers every listed row once by paging, and the total is their number", async () => {
      const rows: Awaited<ReturnType<typeof list>>["rows"] = [];
      for (const offset of [0, 50, 100, 150]) {
        const page = await list(`entityType=${type}&limit=50&offset=${offset}`);
        expect(page.total).toBe(LISTED);
        rows.push(...page.rows);
      }
      const texts = rows.map((row) => row.label);
      expect(new Set(rows.map((row) => row.id)).size).toBe(LISTED);
      expect(texts[0]).toBe(`Aa first ${type}`);
      expect(texts).toContain(`Mul only ${type}`);
      expect(texts.some((text) => text.startsWith("Hidden"))).toBe(false);

      const fillers = rows.filter((row) => row.label === `Filler ${type}`).map((row) => row.id);
      expect(fillers).toHaveLength(FILLERS);
      expect(fillers).toEqual([...fillers].sort());
    });

    it.each([
      ["no search", ""],
      ["a search on the label", "&q=filler"],
      ["a search on the country", "&q=testmark"],
    ])("reads a fixed number of statements, never one per row, with %s", async (_name, extra) => {
      // The page and its count, every row of the list, each filter's counts (ticket 47), and on
      // Clubs and teams the other view's count.
      const expected = { club: 6, league: 4, player: 5 }[type];
      const { statements, mostRows } = await measure(`entityType=${type}&limit=20${extra}`);
      expect(statements).toBe(expected);
      expect(mostRows).toBe(20);
    });

    it("finds a row by its label, its alias, a label it does not show and its country", async () => {
      expect(await labels(`entityType=${type}&q=aa first`)).toEqual([`Aa first ${type}`]);
      expect(await labels(`entityType=${type}&q=nickname`)).toEqual([`Aa first ${type}`]);
      expect(await labels(`entityType=${type}&q=zz mul`)).toEqual([`Aa first ${type}`]);
      expect((await list(`entityType=${type}&q=testmark`)).total).toBe(FILLERS);
      expect((await list(`entityType=${type}&q=testway`)).total).toBe(3);
    });

    it("answers an empty list when nothing it lists matches", async () => {
      for (const q of ["nothing-matches", "hidden"]) {
        const page = await list(`entityType=${type}&q=${q}`);
        expect(page.total).toBe(0);
        expect(page.rows).toEqual([]);
        expect(page.totalAll).toBe(LISTED);
        expect(page.facets.country).toEqual([]);
      }
    });

    it("filters by country", async () => {
      const page = await list(`entityType=${type}&countryIds=${norway}`);
      expect(page.total).toBe(3);
      expect(page.rows.map((row) => row.countryLabel)).toEqual(["Testway", "Testway", "Testway"]);
      const both = await list(`entityType=${type}&countryIds=${denmark},${norway}`);
      expect(both.total).toBe(LISTED);
    });

    it.each([
      "kitType=home",
      "hasPhoto=true",
      "colour=red",
      "countryId=550e8400-e29b-41d4-a716-446655440000",
      "leagueId=550e8400-e29b-41d4-a716-446655440000",
    ])("refuses %s", async (key) => {
      expect((await get(`entityType=${type}&${key}`)).statusCode).toBe(400);
    });
  });

  it("finds clubs and players through what they are linked to", async () => {
    expect(await labels("entityType=club&q=linked league")).toEqual(["Linked club"]);
    expect(await labels("entityType=player&q=linked club")).toEqual(["Linked player"]);
  });

  it("filters clubs by league and Season, and players by league", async () => {
    expect(await labels(`entityType=club&leagueIds=${leagueId}`)).toEqual(["Linked club"]);
    expect(await labels(`entityType=club&seasonId=${seasonId}`)).toEqual(["Linked club"]);
    expect(await labels(`seasonId=${seasonId}`)).toEqual(["Linked club"]);
    expect(await labels(`entityType=player&leagueIds=${leagueId}`)).toEqual(["Linked player"]);
  });

  it.each(["league", "player"])("refuses seasonId on the %s list", async (type) => {
    expect((await get(`entityType=${type}&seasonId=${seasonId}`)).statusCode).toBe(400);
  });

  it("refuses leagueIds on the league list", async () => {
    expect((await get(`entityType=league&leagueIds=${leagueId}`)).statusCode).toBe(400);
  });

  it("treats an empty filter as no filter", async () => {
    expect((await list("entityType=league&countryIds=&leagueIds=")).total).toBe(LISTED);
  });
});
