import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminFindResultSchema, identitySessionSchema } from "@kit/api-contract";
import {
  catalogLabel,
  catalogMark,
  club,
  country,
  createDb,
  kit,
  kitPhoto,
  moderationReport,
  nationalTeam,
  player,
  playerPhoto,
  resetDatabase,
  season,
  staffAudit,
  user,
  userJersey,
  userJerseyPhoto,
} from "@kit/db";
import type { CatalogEntityType, LabelKind, LabelLocale } from "@kit/domain";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { DB } from "../dist/db/db.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

/** More than one group holds, for every group. */
const CROWD = 6;

type Account = { id: string; token: string };
type Label = { text: string; locale?: LabelLocale; kind?: LabelKind };

function one<Row>(rows: Row[]): Row {
  const [row] = rows;
  if (!row) {
    throw new Error("expected a row");
  }
  return row;
}

describe("Find reaches every kind of record in one call (ticket 51)", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let reporter: Account;
  const ids: Record<string, string> = {};

  const get = (query: string, token: string | null = staff.token) =>
    app.inject({
      method: "GET",
      url: `/v1/admin/find${query}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  async function find(q: string) {
    const response = await get(`?q=${encodeURIComponent(q)}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminFindResultSchema.parse(JSON.parse(response.body));
  }

  async function register(email: string, handle: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    await db.update(user).set({ handle }).where(eq(user.id, session.user.id));
    return { id: session.user.id, token: session.accessToken };
  }

  async function label(entityType: CatalogEntityType, entityId: string, texts: Label[]) {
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

  async function insertCountry(iso3166: string, text: string): Promise<string> {
    const row = one(await db.insert(country).values({ iso3166 }).returning());
    await label("country", row.id, [{ text }]);
    return row.id;
  }

  async function insertClub(countryId: string, texts: Label[]): Promise<string> {
    const row = one(await db.insert(club).values({ countryId }).returning());
    await label("club", row.id, texts);
    return row.id;
  }

  async function insertPlayer(countryId: string | null, texts: Label[]): Promise<string> {
    const row = one(await db.insert(player).values({ primaryCountryId: countryId }).returning());
    await label("player", row.id, texts);
    return row.id;
  }

  async function insertSeason(text: string, startsOn: string): Promise<string> {
    return one(
      await db
        .insert(season)
        .values({ label: text, startsOn, endsOn: startsOn, calendarKind: "calendar" })
        .returning(),
    ).id;
  }

  async function insertJersey(
    userId: string,
    side: { clubId: string } | { nationalTeamId: string },
    seasonId: string,
    type: "home" | "away" = "home",
  ): Promise<string> {
    return one(
      await db
        .insert(userJersey)
        .values({ userId, ...side, seasonId, type, size: "m", condition: 7 })
        .returning(),
    ).id;
  }

  async function insertJerseyPhoto(
    userJerseyId: string,
    createdAt: Date,
    role: "front" | "back",
  ): Promise<string> {
    return one(
      await db
        .insert(userJerseyPhoto)
        .values({
          userJerseyId,
          objectKey: `user/${userJerseyId}/${createdAt.getTime()}.jpg`,
          role,
          source: "camera",
          createdAt,
        })
        .returning(),
    ).id;
  }

  /** The statements behind one Find call that reach the records. */
  async function statements(q: string): Promise<number> {
    const spy = vi.spyOn(app.get(DB).$client, "query");
    try {
      await find(q);
      return spy.mock.calls.filter((call) => JSON.stringify(call[0]).includes("/* find */")).length;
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

    staff = await register("find-staff@example.com", "findstaff");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    collector = await register("zephyr-owner@example.com", "zephyrfan");
    reporter = await register("someone@example.com", "whistle");

    const denmark = await insertCountry("DK", "Denmark");
    const norway = await insertCountry("NO", "Norway");

    // Teams: a Club with a stored mark, a national team without one.
    ids.club = await insertClub(denmark, [
      { text: "Zephyr FC" },
      // English wins over language-neutral.
      { text: "Zephyr Fodboldklub", locale: "mul" },
      // An alias that sorts after the label: the shown name is never an alias.
      { text: "Zvindene", kind: "alias" },
    ]);
    await db
      .insert(catalogMark)
      .values({ entityType: "club", entityId: ids.club, objectKey: "mark/zephyr.png" });
    const nationalTeamRow = one(
      await db.insert(nationalTeam).values({ countryId: norway, gender: "men" }).returning(),
    );
    ids.nationalTeam = nationalTeamRow.id;
    await label("national_team", ids.nationalTeam, [{ text: "Zephyria", locale: "mul" }]);
    await db.insert(catalogMark).values({
      entityType: "national_team",
      entityId: ids.nationalTeam,
      objectKey: "mark/zephyria.png",
    });
    // Not shown anywhere: no English or language-neutral label.
    await insertClub(denmark, [{ text: "Zephyr skjult", locale: "da" }]);
    ids.hiddenClub = await insertClub(denmark, [{ text: "Hemmelig", locale: "da" }]);

    ids.season = await insertSeason("2023/24", "2023-07-01");
    const older = await insertSeason("1999/00", "1999-07-01");

    // Kits: a home kit with a photo, an away kit without one, and an older home kit.
    ids.kitHome = one(
      await db
        .insert(kit)
        .values({
          id: "00000000-0000-4000-8000-000000000001",
          clubId: ids.club,
          seasonId: ids.season,
          type: "home",
        })
        .returning(),
    ).id;
    await db.insert(kitPhoto).values({ kitId: ids.kitHome, objectKey: "kit/home.jpg" });
    ids.kitAway = one(
      await db
        .insert(kit)
        // A higher id than the home kit: the order is by type, not by id.
        .values({
          id: "ffffffff-ffff-4fff-bfff-ffffffffffff",
          clubId: ids.club,
          seasonId: ids.season,
          type: "away",
          variant: "Cup",
        })
        .returning(),
    ).id;
    ids.kitOld = one(
      await db.insert(kit).values({ clubId: ids.club, seasonId: older, type: "home" }).returning(),
    ).id;
    ids.kitNational = one(
      await db
        .insert(kit)
        .values({ nationalTeamId: ids.nationalTeam, seasonId: ids.season, type: "home" })
        .returning(),
    ).id;

    // Players: one with a photo and a country, one with neither.
    ids.player = await insertPlayer(denmark, [{ text: "Zeph Jones" }]);
    await db.insert(playerPhoto).values({ playerId: ids.player, objectKey: "player/zeph.jpg" });
    ids.playerBare = await insertPlayer(null, [{ text: "Zeph Bare" }]);
    // Not shown anywhere: no English or language-neutral label.
    await insertPlayer(denmark, [{ text: "Zeph skjult", locale: "da" }]);

    // Jerseys: the Collector's home jersey with two photos, the first one shown.
    ids.jersey = await insertJersey(collector.id, { clubId: ids.club }, ids.season);
    ids.jerseyPhoto = await insertJerseyPhoto(ids.jersey, new Date("2024-01-01T00:00:00Z"), "back");
    await insertJerseyPhoto(ids.jersey, new Date("2024-02-01T00:00:00Z"), "front");
    ids.jerseyNational = await insertJersey(
      collector.id,
      { nationalTeamId: ids.nationalTeam },
      older,
      "away",
    );

    // A jersey whose Club shows no name.
    ids.jerseyUnnamed = await insertJersey(collector.id, { clubId: ids.hiddenClub }, ids.season);

    // Reports: one filed from the jersey, one about an account that is gone.
    ids.report = one(
      await db
        .insert(moderationReport)
        .values({
          reporterId: reporter.id,
          peerId: collector.id,
          userJerseyId: ids.jersey,
          reason: "Stolen photos",
          createdAt: new Date("2024-03-01T00:00:00Z"),
        })
        .returning(),
    ).id;
    ids.reportGone = one(
      await db
        .insert(moderationReport)
        .values({
          reporterId: reporter.id,
          peerId: crypto.randomUUID(),
          reason: "Zephyr spam",
          status: "dismissed",
          closedBy: staff.id,
          closedAt: new Date("2024-04-02T00:00:00Z"),
          note: "Already gone",
          createdAt: new Date("2024-04-01T00:00:00Z"),
        })
        .returning(),
    ).id;

    // A crowd of each kind under one term, more than a group shows.
    const crowdSeason = await insertSeason("Crowdseason", "2010-07-01");
    for (let index = 0; index < CROWD; index += 1) {
      // Straight into the table: the crowd never signs in, and registering is slow.
      const crowdUser = one(
        await db
          .insert(user)
          .values({
            email: `crowd${index}@example.com`,
            handle: `crowd${index}`,
            passwordHash: "not-a-hash",
          })
          .returning(),
      );
      const crowdClub = await insertClub(denmark, [{ text: `Crowd club ${index}` }]);
      await insertPlayer(denmark, [{ text: `Crowd player ${index}` }]);
      await db.insert(kit).values({ clubId: crowdClub, seasonId: crowdSeason, type: "home" });
      await insertJersey(crowdUser.id, { clubId: crowdClub }, crowdSeason);
      await db
        .insert(moderationReport)
        .values({ reporterId: reporter.id, peerId: crowdUser.id, reason: `Crowd ${index}` });
    }
  }, 180_000);

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  describe("who may ask, and what", () => {
    it("answers 401 without a session", async () => {
      expect((await get("?q=zephyr", null)).statusCode).toBe(401);
    });

    it("answers 403 to a Collector", async () => {
      expect((await get("?q=zephyr", collector.token)).statusCode).toBe(403);
    });

    it.each([
      ["no term", ""],
      ["an empty term", "?q="],
      ["one character", "?q=z"],
      ["one character between spaces", "?q=%20z%20"],
      ["a term longer than 100 characters", `?q=${"z".repeat(101)}`],
      ["a second parameter", "?q=zephyr&limit=50"],
    ])("answers 400 to %s", async (_name, query) => {
      expect((await get(query)).statusCode).toBe(400);
    });

    it("takes a term of exactly two characters", async () => {
      expect((await get("?q=ze")).statusCode).toBe(200);
    });
  });

  it("answers every group in one call, each with its identity", async () => {
    const result = await find("zephyr");

    expect(result.collectors).toEqual([
      { id: collector.id, handle: "zephyrfan", email: "zephyr-owner@example.com", role: "user" },
    ]);
    // Newest first.
    expect(result.jerseys).toEqual([
      {
        id: ids.jerseyNational,
        userId: collector.id,
        sideLabel: "Zephyria",
        seasonLabel: "1999/00",
        type: "away",
      },
      {
        id: ids.jersey,
        userId: collector.id,
        sideLabel: "Zephyr FC",
        seasonLabel: "2023/24",
        type: "home",
        photoPath: `/admin/collectors/${collector.id}/jerseys/${ids.jersey}/photos/${ids.jerseyPhoto}?variant=grid`,
      },
    ]);
    expect(result.reports).toEqual([
      {
        id: ids.reportGone,
        status: "dismissed",
        reason: "Zephyr spam",
        reported: { id: expect.any(String), handle: null },
      },
      {
        id: ids.report,
        status: "open",
        reason: "Stolen photos",
        reported: { id: collector.id, handle: "zephyrfan" },
        photoPath: `/admin/collectors/${collector.id}/jerseys/${ids.jersey}/photos/${ids.jerseyPhoto}?variant=grid`,
      },
    ]);
    expect(result.teams).toEqual([
      {
        id: ids.club,
        entityType: "club",
        label: "Zephyr FC",
        monogram: "ZF",
        markPath: `/admin/catalog/clubs/${ids.club}/mark`,
        countryLabel: "Denmark",
        countryCode: "DK",
      },
      {
        id: ids.nationalTeam,
        entityType: "national_team",
        label: "Zephyria",
        monogram: "ZE",
        markPath: `/admin/catalog/national-teams/${ids.nationalTeam}/mark`,
        countryLabel: "Norway",
        countryCode: "NO",
      },
    ]);
    expect(result.kits).toEqual([
      {
        id: ids.kitAway,
        sideLabel: "Zephyr FC",
        seasonLabel: "2023/24",
        type: "away",
        variant: "Cup",
      },
      {
        id: ids.kitHome,
        sideLabel: "Zephyr FC",
        seasonLabel: "2023/24",
        type: "home",
        photoPath: `/admin/catalog/kits/${ids.kitHome}/photo`,
      },
      { id: ids.kitNational, sideLabel: "Zephyria", seasonLabel: "2023/24", type: "home" },
      { id: ids.kitOld, sideLabel: "Zephyr FC", seasonLabel: "1999/00", type: "home" },
    ]);
    expect(result.players).toEqual([]);
  });

  it("finds players by name, with their photo and country", async () => {
    const result = await find("zeph j");
    expect(result.players).toEqual([
      {
        id: ids.player,
        label: "Zeph Jones",
        monogram: "ZJ",
        photoPath: `/admin/catalog/players/${ids.player}/photo`,
        countryLabel: "Denmark",
        countryCode: "DK",
      },
    ]);
    expect((await find("zeph")).players.map((row) => row.label)).toEqual([
      "Zeph Bare",
      "Zeph Jones",
    ]);
    expect((await find("zeph b")).players).toEqual([
      { id: ids.playerBare, label: "Zeph Bare", monogram: "ZB" },
    ]);
  });

  it("matches anywhere in the text, in any case", async () => {
    const result = await find("EPHYR");
    expect(result.collectors.map((row) => row.id)).toEqual([collector.id]);
    expect(result.teams.map((row) => row.id)).toEqual([ids.club, ids.nationalTeam]);
  });

  it("finds a jersey whose side shows no name, with an empty side", async () => {
    expect((await find("hemmelig")).jerseys).toEqual([
      {
        id: ids.jerseyUnnamed,
        userId: collector.id,
        sideLabel: "",
        seasonLabel: "2023/24",
        type: "home",
      },
    ]);
  });

  it("matches a Collector by e-mail as well as handle", async () => {
    expect((await find("zephyrfan")).collectors.map((row) => row.id)).toEqual([collector.id]);
    expect((await find("owner@example")).collectors.map((row) => row.id)).toEqual([collector.id]);
  });

  it("matches a team by an alias it does not show, never by a hidden label", async () => {
    expect((await find("vindene")).teams.map((row) => row.id)).toEqual([ids.club]);
    expect((await find("skjult")).teams).toEqual([]);
  });

  it("matches a report by its reason and by who it is about", async () => {
    expect((await find("stolen")).reports.map((row) => row.id)).toEqual([ids.report]);
    expect((await find("zephyrfan")).reports.map((row) => row.id)).toEqual([ids.report]);
    expect((await find("zephyr-owner")).reports.map((row) => row.id)).toEqual([ids.report]);
  });

  it("matches jerseys and kits word by word across side, season, type and variant", async () => {
    const both = await find("zephyr 2023");
    expect(both.jerseys.map((row) => row.id)).toEqual([ids.jersey]);
    expect(both.kits.map((row) => row.id)).toEqual([ids.kitAway, ids.kitHome, ids.kitNational]);

    const away = await find("zephyria away");
    expect(away.jerseys.map((row) => row.id)).toEqual([ids.jerseyNational]);

    expect((await find("zephyr cup")).kits.map((row) => row.id)).toEqual([ids.kitAway]);
    expect((await find("vindene 1999")).kits.map((row) => row.id)).toEqual([ids.kitOld]);
    expect((await find("vindene 1999")).jerseys).toEqual([]);

    const none = await find("zephyr 1888");
    expect(none.jerseys).toEqual([]);
    expect(none.kits).toEqual([]);
  });

  it("shows at most five of each kind", async () => {
    const result = await find("crowd");
    expect(result.collectors.map((row) => row.handle)).toEqual([
      "crowd0",
      "crowd1",
      "crowd2",
      "crowd3",
      "crowd4",
    ]);
    expect(result.jerseys).toHaveLength(5);
    expect(result.reports).toHaveLength(5);
    expect(result.teams.map((row) => row.label)).toEqual([
      "Crowd club 0",
      "Crowd club 1",
      "Crowd club 2",
      "Crowd club 3",
      "Crowd club 4",
    ]);
    expect(result.kits.map((row) => row.sideLabel)).toEqual([
      "Crowd club 0",
      "Crowd club 1",
      "Crowd club 2",
      "Crowd club 3",
      "Crowd club 4",
    ]);
    expect(result.players.map((row) => row.label)).toEqual([
      "Crowd player 0",
      "Crowd player 1",
      "Crowd player 2",
      "Crowd player 3",
      "Crowd player 4",
    ]);
  });

  it("answers empty groups when nothing matches, and treats % and _ as text", async () => {
    const empty = {
      collectors: [],
      jerseys: [],
      reports: [],
      teams: [],
      kits: [],
      players: [],
    };
    expect(await find("nothing-matches")).toEqual(empty);
    expect(await find("%%")).toEqual(empty);
    expect(await find("__")).toEqual(empty);
  });

  it.each([
    ["a term that matches every kind", "zephyr"],
    ["a crowd", "crowd"],
    ["a term that matches nothing", "nothing-matches"],
  ])("reads six statements, one per group, for %s", async (_name, q) => {
    expect(await statements(q)).toBe(6);
  });

  it("writes no audit record", async () => {
    const before = one(await db.select({ total: count() }).from(staffAudit)).total;
    await find("zephyr");
    await find("crowd");
    expect(one(await db.select({ total: count() }).from(staffAudit)).total).toBe(before);
  });
});
