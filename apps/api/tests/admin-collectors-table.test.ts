import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminCollectorListSchema, identitySessionSchema } from "@kit/api-contract";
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

/** The Collectors list as the shared data table reads it (ticket 43). */
describe("Admin collectors table", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  const ids: Record<string, string> = {};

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
    const response = await get(`/v1/admin/collectors${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminCollectorListSchema.parse(JSON.parse(response.body));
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

    staff = await register("table-staff@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    collector = await register("table-collector@example.com");
    for (const [name, email] of [
      ["anna", "anna@example.com"],
      ["bo", "bo@example.com"],
      ["carl", "carl@example.com"],
      ["dina", "dina@example.com"],
    ] as const) {
      ids[name] = (await register(email)).id;
    }
    // Joined in this order, oldest first: anna, bo, carl, dina.
    const joined = { anna: "2026-01-01", bo: "2026-02-01", carl: "2026-03-01", dina: "2026-04-01" };
    for (const [name, at] of Object.entries(joined)) {
      await db
        .update(user)
        .set({ createdAt: new Date(`${at}T12:00:00Z`), handle: `${name}_kits` })
        .where(eq(user.id, ids[name] ?? ""));
    }
    await db
      .update(user)
      .set({ createdAt: new Date("2025-06-01T12:00:00Z") })
      .where(eq(user.id, staff.id));
    await db
      .update(user)
      .set({ createdAt: new Date("2025-07-01T12:00:00Z") })
      .where(eq(user.id, collector.id));
    // anna has a live comp, bo a lapsed trial, carl a live Apple plan; dina is suspended.
    await pool.query(
      `INSERT INTO entitlement (user_id, source, expires) VALUES
         ($1, 'comp', now() + interval '30 days'),
         ($2, 'trial', now() - interval '1 day'),
         ($3, 'iap_apple', NULL)`,
      [ids.anna, ids.bo, ids.carl],
    );
    await pool.query(
      `UPDATE "user" SET suspended_at = now(), suspended_by = $1, suspended_reason = 'x' WHERE id = $2`,
      [staff.id, ids.dina],
    );
    // carl has three jerseys, anna one.
    const country = await pool.query<{ id: string }>("SELECT id FROM country LIMIT 1");
    const club = await pool.query<{ id: string }>(
      "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
      [country.rows[0]?.id],
    );
    const season = await pool.query<{ id: string }>(
      `INSERT INTO season (label, starts_on, ends_on, calendar_kind)
       VALUES ('2023/24', '2023-07-01', '2024-06-30', 'split_year') RETURNING id`,
    );
    for (const [owner, many] of [
      [ids.carl, 3],
      [ids.anna, 1],
    ] as const) {
      for (let index = 0; index < many; index += 1) {
        await pool.query(
          `INSERT INTO user_jersey (user_id, club_id, season_id, type, size, condition)
           VALUES ($1, $2, $3, 'home', 'm', 8)`,
          [owner, club.rows[0]?.id, season.rows[0]?.id],
        );
      }
    }
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it("refuses without a session, for a Collector, and a bad sort or view", async () => {
    expect((await get("/v1/admin/collectors", null)).statusCode).toBe(401);
    expect((await get("/v1/admin/collectors", collector)).statusCode).toBe(403);
    expect((await get("/v1/admin/collectors?sort=height")).statusCode).toBe(400);
    expect((await get("/v1/admin/collectors?direction=up")).statusCode).toBe(400);
    expect((await get("/v1/admin/collectors?view=maybe")).statusCode).toBe(400);
  });

  it("answers each row with its handle, plan, suspension and jerseys, newest first", async () => {
    const { rows, total, totalAll } = await list();
    expect(total).toBe(6);
    expect(totalAll).toBe(6);
    expect(rows.map((row) => row.handle).slice(0, 4)).toEqual([
      "dina_kits",
      "carl_kits",
      "bo_kits",
      "anna_kits",
    ]);
    const byHandle = Object.fromEntries(rows.map((row) => [row.handle, row]));
    expect(byHandle.anna_kits).toMatchObject({ plan: "comp", suspended: false, jerseyCount: 1 });
    // A lapsed trial is no plan.
    expect(byHandle.bo_kits).toMatchObject({ plan: null, suspended: false, jerseyCount: 0 });
    expect(byHandle.carl_kits).toMatchObject({ plan: "iap_apple", jerseyCount: 3 });
    expect(byHandle.dina_kits).toMatchObject({ plan: null, suspended: true });
  });

  it("searches e-mail and handle, and says how many match out of all", async () => {
    const byHandle = await list("?q=CARL_K");
    expect(byHandle.rows.map((row) => row.handle)).toEqual(["carl_kits"]);
    expect(byHandle.total).toBe(1);
    expect(byHandle.totalAll).toBe(6);
    const byEmail = await list("?q=bo%40example");
    expect(byEmail.rows.map((row) => row.handle)).toEqual(["bo_kits"]);
    // A wildcard is searched for, not matched against everything.
    expect((await list("?q=%25")).total).toBe(0);
  });

  it("switches between all, on a plan and suspended, with a count for each", async () => {
    const plan = await list("?view=plan");
    expect(plan.rows.map((row) => row.handle)).toEqual(["carl_kits", "anna_kits"]);
    expect(plan.total).toBe(2);
    expect(plan.views).toEqual({ all: 6, plan: 2, suspended: 1 });
    const suspended = await list("?view=suspended");
    expect(suspended.rows.map((row) => row.handle)).toEqual(["dina_kits"]);
    // The counts follow the search.
    expect((await list("?q=carl")).views).toEqual({ all: 1, plan: 1, suspended: 0 });
  });

  it("sorts by joined, jerseys or e-mail, either way, and pages", async () => {
    const oldest = await list("?sort=joined&direction=asc");
    expect(oldest.rows[0]?.email).toBe("table-staff@example.com");
    const most = await list("?sort=jerseys&direction=desc");
    expect(most.rows.slice(0, 2).map((row) => row.handle)).toEqual(["carl_kits", "anna_kits"]);
    const fewest = await list("?sort=jerseys&direction=asc&view=plan");
    expect(fewest.rows.map((row) => row.handle)).toEqual(["anna_kits", "carl_kits"]);
    const byEmail = await list("?sort=email&direction=asc&limit=2&offset=1");
    expect(byEmail.rows.map((row) => row.email)).toEqual(["bo@example.com", "carl@example.com"]);
    expect(byEmail.total).toBe(6);
  });

  it("filters by plan, country and role: OR within one, AND across, with a count per value", async () => {
    const country = await pool.query<{ id: string; iso3166: string }>(
      "SELECT id, iso3166 FROM country ORDER BY id LIMIT 1",
    );
    const dk = country.rows[0]?.id ?? "";
    // The country's ISO 3166 code, for its flag (Admin 2.0 · 5, Flag).
    const code = country.rows[0]?.iso3166 ?? null;
    await pool.query(`UPDATE "user" SET country_id = $1 WHERE id = ANY($2::uuid[])`, [
      dk,
      [ids.anna, ids.carl],
    ]);
    // The country's English name wins over its Danish one.
    await pool.query(
      "DELETE FROM catalog_label WHERE entity_type = 'country' AND entity_id = $1 AND kind = 'label'",
      [dk],
    );
    await pool.query(
      `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text, source)
       VALUES ('country', $1, 'da', 'label', 'Testland da', 'seed'),
              ('country', $1, 'en', 'label', 'Testland en', 'seed')`,
      [dk],
    );
    const label = { rows: [{ text: "Testland en" }] };

    const handles = async (query: string) => (await list(query)).rows.map((row) => row.handle);
    expect(await handles("?plan=comp")).toEqual(["anna_kits"]);
    expect(await handles("?plan=comp&plan=iap_apple")).toEqual(["carl_kits", "anna_kits"]);
    expect((await list("?plan=none")).total).toBe(4);
    expect(await handles(`?plan=iap_apple&country=${dk}`)).toEqual(["carl_kits"]);
    expect(await handles("?country=none&role=user&view=suspended")).toEqual(["dina_kits"]);
    expect((await list("?role=admin")).rows.map((row) => row.email)).toEqual([
      "table-staff@example.com",
    ]);

    const all = await list();
    expect(all.facets.plan).toEqual([
      { value: "comp", count: 1 },
      { value: "iap_apple", count: 1 },
      { value: "none", count: 4 },
    ]);
    expect(all.facets.country).toEqual([
      { value: dk, label: label.rows[0]?.text ?? null, code, count: 2 },
      { value: "none", label: null, code: null, count: 4 },
    ]);
    expect(all.facets.role).toEqual([
      { value: "admin", count: 1 },
      { value: "user", count: 5 },
    ]);

    // A filter's own counts ignore it; the others follow it.
    const comp = await list("?plan=comp");
    expect(comp.facets.plan).toEqual(all.facets.plan);
    expect(comp.facets.country).toEqual([
      { value: dk, label: label.rows[0]?.text ?? null, code, count: 1 },
    ]);
    expect(comp.views).toEqual({ all: 1, plan: 1, suspended: 0 });
    // The counts follow the search and the view too.
    expect((await list("?q=carl")).facets.plan).toEqual([{ value: "iap_apple", count: 1 }]);
    expect((await list("?view=suspended")).facets.plan).toEqual([{ value: "none", count: 1 }]);
  });

  it("lists no plan last, after every source", async () => {
    // bo's lapsed trial becomes live; "trial" sorts after "none" by name, yet "none" stays last.
    await pool.query(
      `UPDATE entitlement SET expires = now() + interval '3 days' WHERE user_id = $1`,
      [ids.bo],
    );
    const { facets } = await list();
    expect(facets.plan.map((facet) => facet.value)).toEqual(["comp", "iap_apple", "trial", "none"]);
  });

  it("refuses a value no filter has", async () => {
    expect((await get("/v1/admin/collectors?plan=gold")).statusCode).toBe(400);
    expect((await get("/v1/admin/collectors?country=denmark")).statusCode).toBe(400);
    expect((await get("/v1/admin/collectors?role=owner")).statusCode).toBe(400);
  });
});
