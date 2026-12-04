import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminCollectorJerseyDrillSchema,
  adminCollectorJerseyIndexSchema,
  adminCollectorJerseyListSchema,
  adminCollectorListSchema,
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
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { DB } from "../dist/db/db.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const JERSEYS = 120;
const FILLER_USERS = 120;

describe("Admin collectors and jerseys page in the database", () => {
  let app: NestFastifyApplication;
  let pool: ReturnType<typeof createDb>["pool"];
  let token: string;
  let ownerId: string;
  let unlabelledId: string;

  async function register(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  const get = (url: string) =>
    app.inject({
      method: "GET",
      url: `/v1/admin${url}`,
      headers: { authorization: `Bearer ${token}` },
    });

  async function read<T>(url: string, schema: { parse: (body: unknown) => T }): Promise<T> {
    const response = await get(url);
    expect(response.statusCode, response.body).toBe(200);
    return schema.parse(JSON.parse(response.body));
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

    const connection = createDb(DATABASE_URL);
    pool = connection.pool;
    const { db } = connection;

    const staff = await register("paging-staff@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.user.id));
    token = staff.accessToken;
    ownerId = (await register("paging_owner@example.com")).user.id;
    // Differs from the owner only where the owner has an underscore.
    await register("pagingxowner@example.com");

    // One shared timestamp: the order must not depend on createdAt alone.
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    await db.insert(user).values(
      Array.from({ length: FILLER_USERS }, (_, index) => ({
        email: `filler-${index}@example.com`,
        passwordHash: "x",
        handle: `filler_${index}`,
        createdAt,
      })),
    );

    const [insertedCountry] = await db
      .insert(country)
      .values({ iso3166: "DK" })
      .returning({ id: country.id });
    const [insertedLeague] = await db
      .insert(league)
      .values({ countryId: insertedCountry!.id })
      .returning({ id: league.id });
    const [labelled, unlabelled] = await db
      .insert(club)
      .values([
        { countryId: insertedCountry!.id, kind: "club" },
        { countryId: insertedCountry!.id, kind: "club" },
      ])
      .returning({ id: club.id });
    await db.insert(catalogLabel).values({
      entityType: "club",
      entityId: labelled!.id,
      locale: "en",
      kind: "label",
      text: "FC Copenhagen",
      source: "seed",
    });
    const [insertedSeason] = await db
      .insert(season)
      .values({
        leagueId: insertedLeague!.id,
        label: "2024/25",
        startsOn: "2024-07-01",
        endsOn: "2025-06-30",
        calendarKind: "split_year",
      })
      .returning({ id: season.id });

    const jersey = {
      userId: ownerId,
      seasonId: insertedSeason!.id,
      type: "home" as const,
      size: "m" as const,
      condition: 7 as const,
      createdAt,
    };
    await db
      .insert(userJersey)
      .values(Array.from({ length: JERSEYS - 1 }, () => ({ ...jersey, clubId: labelled!.id })));
    const [gap] = await db
      .insert(userJersey)
      .values({ ...jersey, clubId: unlabelled!.id })
      .returning({ id: userJersey.id });
    unlabelledId = gap!.id;
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  type PagedList = { total: number; rows: { id: string }[] };
  const lists: {
    name: string;
    url: () => string;
    schema: { parse: (body: unknown) => PagedList };
    total: number;
  }[] = [
    {
      name: "collectors",
      url: () => "/collectors",
      schema: adminCollectorListSchema,
      total: FILLER_USERS + 3,
    },
    {
      name: "all jerseys",
      url: () => "/collectors/jerseys",
      schema: adminCollectorJerseyIndexSchema,
      total: JERSEYS,
    },
    {
      name: "one collector's jerseys",
      url: () => `/collectors/${ownerId}/jerseys`,
      schema: adminCollectorJerseyListSchema,
      total: JERSEYS,
    },
  ];

  describe.each(lists)("$name", ({ url, schema, total }) => {
    it("answers 50 rows by default and the true total", async () => {
      const body = await read(url(), schema);
      expect(body.rows).toHaveLength(50);
      expect(body.total).toBe(total);
    });

    it("walks every row exactly once, also when rows share a timestamp", async () => {
      const seen: string[] = [];
      for (let offset = 0; offset < total; offset += 40) {
        const body = await read(`${url()}?limit=40&offset=${offset}`, schema);
        expect(body.total).toBe(total);
        seen.push(...body.rows.map((row) => row.id));
      }
      expect(seen).toHaveLength(total);
      expect(new Set(seen).size).toBe(total);
    });

    it("keeps the total on a page past the end", async () => {
      const body = await read(`${url()}?offset=5000`, schema);
      // The Collectors list also answers totalAll and views since ticket 43.
      expect(body).toMatchObject({ total, rows: [] });
    });

    it.each([
      "limit=0",
      "limit=101",
      "limit=-1",
      "limit=1.5",
      "limit=abc",
      "limit=10&limit=20",
      "offset=-1",
      "offset=abc",
      "offset=1.5",
      "offset=99999999999999999999",
    ])("rejects %s", async (query) => {
      expect((await get(`${url()}?${query}`)).statusCode).toBe(400);
    });

    it("does not bind one parameter per row of the table", async () => {
      const client = app.get(DB).$client;
      const query = vi.spyOn(client, "query");
      try {
        await read(`${url()}?limit=2`, schema);
        const bound = query.mock.calls.map((call) => {
          const values: unknown = call[1];
          return Array.isArray(values) ? values.length : 0;
        });
        expect(bound.length).toBeGreaterThan(0);
        expect(Math.max(...bound)).toBeLessThan(20);
      } finally {
        query.mockRestore();
      }
    });
  });

  it("searches in SQL: the total is the total for the search", async () => {
    const fillers = await read("/collectors?q=filler-&limit=10", adminCollectorListSchema);
    expect(fillers.total).toBe(FILLER_USERS);
    expect(fillers.rows).toHaveLength(10);

    const jerseys = await read(
      "/collectors/jerseys?q=copenhagen&limit=10",
      adminCollectorJerseyIndexSchema,
    );
    expect(jerseys.total).toBe(JERSEYS - 1);
    expect(jerseys.rows).toHaveLength(10);
  });

  it("counts jerseys per collector on the page", async () => {
    const body = await read("/collectors?q=paging_owner", adminCollectorListSchema);
    expect(body.rows.map((row) => row.jerseyCount)).toEqual([JERSEYS]);
  });

  it.each([
    ["_", "paging_owner", 1],
    ["%", "paging%25owner", 0],
    ["\\", "paging%5C_owner", 0],
  ])("matches %s literally in a search", async (_character, q, total) => {
    expect((await read(`/collectors?q=${q}`, adminCollectorListSchema)).total).toBe(total);
    expect((await read(`/collectors/jerseys?q=${q}`, adminCollectorJerseyIndexSchema)).total).toBe(
      total * JERSEYS,
    );
  });

  it("shows a jersey whose club has no label as a row with an empty label", async () => {
    const index = await read(
      "/collectors/jerseys?limit=100&offset=20",
      adminCollectorJerseyIndexSchema,
    );
    const first = await read("/collectors/jerseys?limit=20", adminCollectorJerseyIndexSchema);
    expect([...first.rows, ...index.rows].find((row) => row.id === unlabelledId)?.clubLabel).toBe(
      "",
    );

    const drill = await read(
      `/collectors/${ownerId}/jerseys/${unlabelledId}`,
      adminCollectorJerseyDrillSchema,
    );
    expect(drill.clubLabel).toBe("");
  });

  it("still answers 404 for a collector that does not exist", async () => {
    const response = await get("/collectors/550e8400-e29b-41d4-a716-446655440099/jerseys");
    expect(response.statusCode).toBe(404);
  });
});
