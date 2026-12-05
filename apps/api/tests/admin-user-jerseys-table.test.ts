import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminCollectorJerseyIndexSchema,
  adminCollectorUserSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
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

/** The Jerseys list as the shared data table reads it, and one Collector's part of it (ticket 46). */
describe("Admin UserJerseys table", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let anna: Account;
  let bo: Account;
  const jersey: Record<string, string> = {};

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

  const get = (url: string, who: Account | null = staff) =>
    app.inject({
      method: "GET",
      url,
      headers: who ? { authorization: `Bearer ${who.token}` } : {},
    });

  async function list(query = "") {
    const response = await get(`/v1/admin/collectors/jerseys${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminCollectorJerseyIndexSchema.parse(JSON.parse(response.body));
  }

  const names = (rows: { id: string }[]) =>
    rows.map((row) => Object.keys(jersey).find((name) => jersey[name] === row.id));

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

    staff = await register("jerseys-staff@example.com");
    await db.update(user).set({ role: "admin", handle: "staff_kits" }).where(eq(user.id, staff.id));
    anna = await register("anna@example.com");
    bo = await register("bo@example.com");
    await db.update(user).set({ handle: "anna_kits" }).where(eq(user.id, anna.id));
    await db.update(user).set({ handle: "bo_kits" }).where(eq(user.id, bo.id));

    const country = await pool.query<{ id: string }>("SELECT id FROM country LIMIT 1");
    const club = async (label: string, locale: string) => {
      const inserted = await pool.query<{ id: string }>(
        "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
        [country.rows[0]?.id],
      );
      const id = inserted.rows[0]?.id ?? "";
      await pool.query(
        `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
         VALUES ('club', $1, $2, 'label', $3)`,
        [id, locale, label],
      );
      return id;
    };
    const arsenal = await club("Arsenal", "en");
    // Named in Danish only: the list still sorts and searches it by that name.
    const brondby = await club("Brøndby IF", "da");
    const season = await pool.query<{ id: string }>(
      `INSERT INTO season (label, starts_on, ends_on, calendar_kind)
       VALUES ('2023/24', '2023-07-01', '2024-06-30', 'split_year') RETURNING id`,
    );
    const seasonId = season.rows[0]?.id;
    // Added in this order, oldest first.
    const seed = [
      ["annaHome", anna.id, arsenal, "home", false, false, "2026-01-01"],
      ["annaAway", anna.id, brondby, "away", true, false, "2026-02-01"],
      ["boThird", bo.id, arsenal, "third", false, true, "2026-03-01"],
      ["boHome", bo.id, brondby, "home", false, false, "2026-04-01"],
    ] as const;
    for (const [name, owner, clubId, type, isPrivate, bidding, added] of seed) {
      const inserted = await pool.query<{ id: string }>(
        `INSERT INTO user_jersey
           (user_id, club_id, season_id, type, size, condition, private, bidding_enabled, created_at)
         VALUES ($1, $2, $3, $4, 'm', 8, $5, $6, $7) RETURNING id`,
        [owner, clubId, seasonId, type, isPrivate, bidding, `${added}T12:00:00Z`],
      );
      jersey[name] = inserted.rows[0]?.id ?? "";
    }
    await pool.query("UPDATE user_jersey SET hidden_at = now(), hidden_by = $1 WHERE id = $2", [
      staff.id,
      jersey.boThird,
    ]);
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, and a bad sort, filter or owner", async () => {
    expect((await get("/v1/admin/collectors/jerseys", null)).statusCode).toBe(401);
    expect((await get("/v1/admin/collectors/jerseys", anna)).statusCode).toBe(403);
    for (const query of [
      "sort=size",
      "direction=up",
      "visibility=public",
      "state=gone",
      "owner=x",
    ]) {
      expect((await get(`/v1/admin/collectors/jerseys?${query}`)).statusCode, query).toBe(400);
    }
  });

  it("answers each UserJersey with its owner, visibility and Hidden by Staff, newest first", async () => {
    const { rows, total, totalAll } = await list();
    expect(total).toBe(4);
    expect(totalAll).toBe(4);
    expect(names(rows)).toEqual(["boHome", "boThird", "annaAway", "annaHome"]);
    const byName = Object.fromEntries(rows.map((row, index) => [names(rows)[index], row]));
    expect(byName.annaHome).toMatchObject({
      userId: anna.id,
      userEmail: "anna@example.com",
      userHandle: "anna_kits",
      userRole: "user",
      clubLabel: "Arsenal",
      seasonLabel: "2023/24",
      type: "home",
      visibility: "visible",
      hiddenByStaff: false,
      createdAt: "2026-01-01T12:00:00.000Z",
    });
    expect(byName.annaAway).toMatchObject({ visibility: "private", clubLabel: "Brøndby IF" });
    expect(byName.boThird).toMatchObject({ visibility: "open_for_bids", hiddenByStaff: true });
  });

  it("searches club, season, handle and e-mail, and says how many match out of all", async () => {
    const club = await list("?q=arsen");
    expect(names(club.rows)).toEqual(["boThird", "annaHome"]);
    expect(club.total).toBe(2);
    expect(club.totalAll).toBe(4);
    expect(names((await list("?q=BR%C3%98NDBY")).rows)).toEqual(["boHome", "annaAway"]);
    expect(names((await list("?q=bo_k")).rows)).toEqual(["boHome", "boThird"]);
    expect(names((await list("?q=anna%40example")).rows)).toEqual(["annaAway", "annaHome"]);
    expect((await list("?q=2023%2F24")).total).toBe(4);
    // A wildcard is searched for, not matched against everything.
    expect((await list("?q=%25")).total).toBe(0);
  });

  it("sorts by added, club or owner, either way, and pages", async () => {
    expect(names((await list("?sort=added&direction=asc")).rows)).toEqual([
      "annaHome",
      "annaAway",
      "boThird",
      "boHome",
    ]);
    const byClub = await list("?sort=club&direction=asc");
    expect(names(byClub.rows).slice(0, 2).sort()).toEqual(["annaHome", "boThird"]);
    const byClubDesc = await list("?sort=club&direction=desc");
    expect(names(byClubDesc.rows).slice(0, 2).sort()).toEqual(["annaAway", "boHome"]);
    const byOwner = await list("?sort=owner&direction=desc");
    expect(names(byOwner.rows).slice(0, 2).sort()).toEqual(["boHome", "boThird"]);
    const paged = await list("?sort=added&direction=asc&limit=2&offset=1");
    expect(names(paged.rows)).toEqual(["annaAway", "boThird"]);
    expect(paged.total).toBe(4);
  });

  it("filters by visibility and state: OR within one, AND across, with a count per value", async () => {
    const visible = await list("?visibility=visible");
    expect(names(visible.rows)).toEqual(["boHome", "annaHome"]);
    expect(visible.total).toBe(2);
    expect(visible.totalAll).toBe(4);
    // A filter's own counts ignore it; the other filter's follow it.
    expect(visible.facets.visibility).toEqual([
      { value: "private", count: 1 },
      { value: "visible", count: 2 },
      { value: "open_for_bids", count: 1 },
    ]);
    expect(visible.facets.state).toEqual([{ value: "shown", count: 2 }]);

    const either = await list("?visibility=visible&visibility=private");
    expect(either.total).toBe(3);
    const hidden = await list("?state=hidden");
    expect(names(hidden.rows)).toEqual(["boThird"]);
    expect(hidden.facets.visibility).toEqual([{ value: "open_for_bids", count: 1 }]);
    expect(hidden.facets.state).toEqual([
      { value: "shown", count: 3 },
      { value: "hidden", count: 1 },
    ]);
    expect((await list("?visibility=open_for_bids&state=shown")).total).toBe(0);
    // The counts follow the search.
    expect((await list("?q=anna")).facets.state).toEqual([{ value: "shown", count: 2 }]);
  });

  it("lists one Collector's UserJerseys, whose count is the whole", async () => {
    const own = await list(`?owner=${anna.id}`);
    expect(names(own.rows)).toEqual(["annaAway", "annaHome"]);
    expect(own.totalAll).toBe(2);
    const filtered = await list(`?owner=${anna.id}&visibility=private`);
    expect(names(filtered.rows)).toEqual(["annaAway"]);
    expect(filtered.total).toBe(1);
    expect(filtered.totalAll).toBe(2);
    expect(filtered.facets.state).toEqual([{ value: "shown", count: 1 }]);
  });

  it("names a national team, skips other languages, marks a Staff owner and sorts by handle", async () => {
    const country = await pool.query<{ id: string }>("SELECT id FROM country LIMIT 1");
    const team = await pool.query<{ id: string }>(
      "INSERT INTO national_team (country_id, gender) VALUES ($1, 'men') RETURNING id",
      [country.rows[0]?.id],
    );
    const club = await pool.query<{ id: string }>(
      "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
      [country.rows[0]?.id],
    );
    await pool.query(
      `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
       VALUES ('national_team', $1, 'en', 'label', 'Denmark'), ('club', $2, 'sv', 'label', 'Malmö FF')`,
      [team.rows[0]?.id, club.rows[0]?.id],
    );
    const season = await pool.query<{ id: string }>("SELECT id FROM season LIMIT 1");
    for (const [name, side] of [
      ["staffTeam", { national_team_id: team.rows[0]?.id, club_id: null }],
      ["staffSwedish", { national_team_id: null, club_id: club.rows[0]?.id }],
    ] as const) {
      const inserted = await pool.query<{ id: string }>(
        `INSERT INTO user_jersey (user_id, club_id, national_team_id, season_id, type, size, condition)
         VALUES ($1, $2, $3, $4, 'home', 'm', 8) RETURNING id`,
        [staff.id, side.club_id, side.national_team_id, season.rows[0]?.id],
      );
      jersey[name] = inserted.rows[0]?.id ?? "";
    }

    const own = await list(`?owner=${staff.id}&sort=club&direction=asc`);
    const byName = Object.fromEntries(own.rows.map((row, index) => [names(own.rows)[index], row]));
    expect(byName.staffTeam).toMatchObject({ clubLabel: "Denmark", userRole: "admin" });
    // Admin reads English, the default and Danish; a Swedish name alone is no name.
    expect(byName.staffSwedish?.clubLabel).toBe("");

    // By handle, "aa_staff" sorts first; by e-mail, "jerseys-staff@" would sort last.
    await db.update(user).set({ handle: "aa_staff" }).where(eq(user.id, staff.id));
    const byOwner = await list("?sort=owner&direction=asc");
    expect(names(byOwner.rows).slice(0, 2).sort()).toEqual(["staffSwedish", "staffTeam"]);
    await db.update(user).set({ handle: "staff_kits" }).where(eq(user.id, staff.id));
  });

  it("names the Collector by handle on their page", async () => {
    const response = await get(`/v1/admin/collectors/${bo.id}`);
    expect(response.statusCode, response.body).toBe(200);
    expect(adminCollectorUserSchema.parse(JSON.parse(response.body)).handle).toBe("bo_kits");
  });
});
