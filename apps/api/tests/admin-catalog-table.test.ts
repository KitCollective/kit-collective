import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminStamdataListSchema, identitySessionSchema } from "@kit/api-contract";
import {
  catalogLabel,
  catalogMark,
  club,
  country,
  createDb,
  league,
  nationalTeam,
  player,
  playerClubSeason,
  resetDatabase,
  season,
  teamSeason,
  user,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ADMIN_OBJECT_STORE } from "../dist/admin/admin-catalog.service.js";
import { AppModule } from "../dist/app.module.js";
import { createMemoryObjectStore } from "../dist/collection/object-store.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const objectStore = createMemoryObjectStore();
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

/**
 * Ticket 47: the catalog lists on the shared data table. Each list answers how many match out of
 * all, its filters' values with counts, and each row's country code for its flag; Clubs and teams
 * answers the Club and National team views with their counts.
 */
describe("The catalog lists in the database (ticket 47)", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let token: string;
  const ids: Record<string, string> = {};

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

  async function label(
    entityType: "country" | "club" | "league" | "player" | "national_team",
    entityId: string,
    text: string,
    kind: "label" | "alias" = "label",
  ) {
    await db.insert(catalogLabel).values({
      entityType,
      entityId,
      locale: "en",
      kind,
      text,
      source: "seed",
    });
  }

  async function one<T>(rows: Promise<T[]>): Promise<T> {
    const [row] = await rows;
    if (!row) {
      throw new Error("expected a row");
    }
    return row;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_OBJECT_STORE)
      .useValue(objectStore)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    ({ db, pool } = createDb(DATABASE_URL));
    const registered = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: "catalog-table-staff@example.com", password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(registered.body));
    token = session.accessToken;
    await db.update(user).set({ role: "admin" }).where(eq(user.id, session.user.id));

    for (const [key, iso3166, text] of [
      ["dk", "DK", "Testmark"],
      ["no", "NO", "Testway"],
    ] as const) {
      ids[key] = (await one(db.insert(country).values({ iso3166 }).returning())).id;
      await label("country", ids[key] ?? "", text);
    }
    const dk = ids.dk ?? "";
    const no = ids.no ?? "";
    // Found by a name it is also known by, not only its shown one.
    await label("country", no, "Norge", "alias");

    for (const [key, countryId, text] of [
      ["superliga", dk, "Testliga"],
      ["eliteserien", no, "Testserien"],
    ] as const) {
      ids[key] = (await one(db.insert(league).values({ countryId }).returning())).id;
      await label("league", ids[key] ?? "", text);
      ids[`${key}Season`] = (
        await one(
          db
            .insert(season)
            .values({
              leagueId: ids[key] ?? "",
              label: "2024/25",
              startsOn: "2024-07-01",
              endsOn: "2025-06-30",
              calendarKind: "split_year",
            })
            .returning(),
        )
      ).id;
    }

    for (const [key, countryId, text, seasonKey] of [
      ["fck", dk, "Copenhagen Test", "superligaSeason"],
      ["fcm", dk, "Midtjylland Test", "superligaSeason"],
      ["bodo", no, "Bodo Test", "eliteserienSeason"],
    ] as const) {
      ids[key] = (await one(db.insert(club).values({ countryId }).returning())).id;
      await label("club", ids[key] ?? "", text);
      await db
        .insert(teamSeason)
        .values({ clubId: ids[key] ?? "", seasonId: ids[seasonKey] ?? "" });
    }

    for (const [key, countryId, text] of [
      ["denmarkTeam", dk, "Testmark men"],
      ["norwayTeam", no, "Testway men"],
    ] as const) {
      ids[key] = (
        await one(db.insert(nationalTeam).values({ countryId, gender: "men" }).returning())
      ).id;
      await label("national_team", ids[key] ?? "", text);
    }
    // A national team with no name yet is not listed and not counted.
    await db.insert(nationalTeam).values({ countryId: dk, gender: "women" });
    await db.insert(catalogMark).values({
      entityType: "national_team",
      entityId: ids.norwayTeam ?? "",
      objectKey: "marks/national_team/norway.png",
    });
    await objectStore.putObject("marks/national_team/norway.png", PNG);

    ids.player = (await one(db.insert(player).values({ primaryCountryId: no }).returning())).id;
    await label("player", ids.player, "Test Player");
    await db.insert(playerClubSeason).values({
      playerId: ids.player,
      clubId: ids.bodo ?? "",
      seasonId: ids.eliteserienSeason ?? "",
    });
    // Copenhagen in a second Superliga season: still one club in that league's count.
    const later = await one(
      db
        .insert(season)
        .values({
          leagueId: ids.superliga ?? "",
          label: "2025/26",
          startsOn: "2025-07-01",
          endsOn: "2026-06-30",
          calendarKind: "split_year",
        })
        .returning(),
    );
    await db.insert(teamSeason).values({ clubId: ids.fck ?? "", seasonId: later.id });
    await db.insert(playerClubSeason).values({
      playerId: ids.player,
      clubId: ids.fck ?? "",
      seasonId: later.id,
    });
    ids.danishPlayer = (
      await one(db.insert(player).values({ primaryCountryId: dk }).returning())
    ).id;
    await label("player", ids.danishPlayer, "Dansk Spiller");
    await db.insert(playerClubSeason).values({
      playerId: ids.danishPlayer,
      clubId: ids.fck ?? "",
      seasonId: later.id,
    });
    // A player with no country counts in no country.
    ids.stateless = (await one(db.insert(player).values({}).returning())).id;
    await label("player", ids.stateless, "Stateless Spiller");
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  it("answers clubs with all, the views, the facets and each row's country code", async () => {
    const page = await list("entityType=club");
    expect(page.total).toBe(3);
    expect(page.totalAll).toBe(3);
    expect(page.views).toEqual({ club: 3, national_team: 2 });
    expect(page.facets.country).toEqual([
      { value: ids.dk, label: "Testmark", code: "DK", count: 2 },
      { value: ids.no, label: "Testway", code: "NO", count: 1 },
    ]);
    expect(page.facets.league).toEqual([
      { value: ids.superliga, label: "Testliga", count: 2 },
      { value: ids.eliteserien, label: "Testserien", count: 1 },
    ]);
    expect(page.rows.map((row) => [row.label, row.countryLabel, row.countryCode])).toEqual([
      ["Bodo Test", "Testway", "NO"],
      ["Copenhagen Test", "Testmark", "DK"],
      ["Midtjylland Test", "Testmark", "DK"],
    ]);
  });

  it("counts a filter's values without itself, and under the search and the other filters", async () => {
    const norway = await list(`entityType=club&countryIds=${ids.no}`);
    expect(norway.total).toBe(1);
    expect(norway.totalAll).toBe(3);
    expect(norway.facets.country).toEqual((await list("entityType=club")).facets.country);
    expect(norway.facets.league).toEqual([
      { value: ids.eliteserien, label: "Testserien", count: 1 },
    ]);
    // The views follow the search and the country, so both say what each would show.
    expect(norway.views).toEqual({ club: 1, national_team: 1 });

    const liga = await list(`entityType=club&leagueIds=${ids.superliga}`);
    expect(liga.facets.country).toEqual([
      { value: ids.dk, label: "Testmark", code: "DK", count: 2 },
    ]);
    expect((await list("entityType=club&q=midtjylland")).facets.league).toEqual([
      { value: ids.superliga, label: "Testliga", count: 1 },
    ]);
    expect((await list("entityType=club&q=midtjylland")).views).toEqual({
      club: 1,
      national_team: 0,
    });
  });

  it("lists national teams as their own view, with country codes and their mark", async () => {
    const page = await list("entityType=national_team");
    expect(page.total).toBe(2);
    expect(page.totalAll).toBe(2);
    expect(page.views).toEqual({ club: 3, national_team: 2 });
    expect(page.facets).toEqual({
      country: [
        { value: ids.dk, label: "Testmark", code: "DK", count: 1 },
        { value: ids.no, label: "Testway", code: "NO", count: 1 },
      ],
    });
    expect(page.rows).toEqual([
      {
        entityType: "national_team",
        id: ids.denmarkTeam,
        label: "Testmark men",
        monogram: "TM",
        countryLabel: "Testmark",
        countryCode: "DK",
      },
      {
        entityType: "national_team",
        id: ids.norwayTeam,
        label: "Testway men",
        monogram: "TM",
        countryLabel: "Testway",
        countryCode: "NO",
        markPath: `/admin/catalog/national-teams/${ids.norwayTeam}/mark`,
      },
    ]);
    expect(
      (await list(`entityType=national_team&countryIds=${ids.no}`)).rows.map((row) => row.label),
    ).toEqual(["Testway men"]);
    expect((await list("entityType=national_team&q=testmark")).total).toBe(1);
  });

  it.each([
    "leagueIds=550e8400-e29b-41d4-a716-446655440000",
    "seasonId=550e8400-e29b-41d4-a716-446655440000",
  ])("refuses %s on the national team list", async (query) => {
    expect((await get(`entityType=national_team&${query}`)).statusCode).toBe(400);
  });

  it("answers competitions with a country facet and no views", async () => {
    const page = await list("entityType=league");
    expect(page.totalAll).toBe(2);
    expect(page.views).toBeUndefined();
    expect(page.facets).toEqual({
      country: [
        { value: ids.dk, label: "Testmark", code: "DK", count: 1 },
        { value: ids.no, label: "Testway", code: "NO", count: 1 },
      ],
    });
    expect(page.rows.map((row) => row.countryCode)).toEqual(["DK", "NO"]);
  });

  it("answers players with country and league facets", async () => {
    const page = await list(`entityType=player&q=test player`);
    // All three named players, of which the search matches one.
    expect(page.total).toBe(1);
    expect(page.totalAll).toBe(3);
    expect(page.views).toBeUndefined();
    expect(page.facets).toEqual({
      country: [{ value: ids.no, label: "Testway", code: "NO", count: 1 }],
      league: [
        { value: ids.superliga, label: "Testliga", count: 1 },
        { value: ids.eliteserien, label: "Testserien", count: 1 },
      ],
    });
    expect(page.rows[0]?.countryCode).toBe("NO");
  });

  it("keeps every filter's own values while it filters, on every list", async () => {
    const both = [
      { value: ids.dk, label: "Testmark", code: "DK", count: 1 },
      { value: ids.no, label: "Testway", code: "NO", count: 1 },
    ];
    // A league filter on clubs narrows the clubs, not the league list.
    const liga = await list(`entityType=club&leagueIds=${ids.superliga}`);
    expect(liga.rows.map((row) => row.label)).toEqual(["Copenhagen Test", "Midtjylland Test"]);
    expect(liga.facets.league).toEqual([
      { value: ids.superliga, label: "Testliga", count: 2 },
      { value: ids.eliteserien, label: "Testserien", count: 1 },
    ]);

    const teams = await list(`entityType=national_team&countryIds=${ids.no}`);
    expect(teams.facets.country).toEqual(both);

    const leagues = await list(`entityType=league&countryIds=${ids.no}`);
    expect(leagues.rows.map((row) => row.label)).toEqual(["Testserien"]);
    expect(leagues.facets.country).toEqual(both);

    const players = await list(`entityType=player&countryIds=${ids.no}`);
    expect(players.rows.map((row) => row.label)).toEqual(["Test Player"]);
    expect(players.facets.country).toEqual(both);
    const inLeague = await list(`entityType=player&leagueIds=${ids.eliteserien}`);
    expect(inLeague.rows.map((row) => row.label)).toEqual(["Test Player"]);
    // The Danish player is in Superliga only, so the league filter's own list still counts him.
    expect(inLeague.facets.league).toEqual([
      { value: ids.superliga, label: "Testliga", count: 2 },
      { value: ids.eliteserien, label: "Testserien", count: 1 },
    ]);
  });

  it("finds a national team by its own name or its country's, and counts only named ones", async () => {
    expect((await list("entityType=national_team&q=testway men")).rows.map((r) => r.label)).toEqual(
      ["Testway men"],
    );
    expect((await list("entityType=national_team&q=norge")).rows.map((r) => r.label)).toEqual([
      "Testway men",
    ]);
    expect((await list("entityType=national_team")).totalAll).toBe(2);
  });

  it("lists a player without a country under no country", async () => {
    const page = await list("entityType=player");
    expect(page.totalAll).toBe(3);
    expect(page.facets.country).toEqual([
      { value: ids.dk, label: "Testmark", code: "DK", count: 1 },
      { value: ids.no, label: "Testway", code: "NO", count: 1 },
    ]);
  });

  it("serves a national team's mark to Staff, and refuses a bad id", async () => {
    const mark = await app.inject({
      method: "GET",
      url: `/v1/admin/catalog/national-teams/${ids.norwayTeam}/mark`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(mark.statusCode).toBe(200);
    expect(mark.headers["content-type"]).toContain("image/png");
    const none = await app.inject({
      method: "GET",
      url: `/v1/admin/catalog/national-teams/${ids.denmarkTeam}/mark`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(none.statusCode).toBe(404);
    const bad = await app.inject({
      method: "GET",
      url: "/v1/admin/catalog/national-teams/norway/mark",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(bad.statusCode).toBe(400);
    const anonymous = await app.inject({
      method: "GET",
      url: `/v1/admin/catalog/national-teams/${ids.norwayTeam}/mark`,
    });
    expect(anonymous.statusCode).toBe(401);
  });
});
