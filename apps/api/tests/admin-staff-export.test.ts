import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminStaffAuditListSchema,
  identityExportSchema,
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

describe("Staff exports a Collector's data through the self-export", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  function staffExport(target: string, as: Account = staff) {
    return app.inject({
      method: "GET",
      url: `/v1/admin/collectors/${target}/export`,
      headers: { authorization: `Bearer ${as.token}` },
    });
  }

  async function audit() {
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/audit",
      headers: { authorization: `Bearer ${staff.token}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  async function clearAudit() {
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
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

    staff = await register("export-staff@example.com");
    collector = await register("export-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    await db
      .update(user)
      .set({
        fullName: "Bo Jensen",
        phone: "+4512345678",
        birthday: "1990-04-02",
        aboutMe: "Shirts",
      })
      .where(eq(user.id, collector.id));

    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    const [lg] = await db
      .insert(league)
      .values({ countryId: dk?.id ?? "" })
      .returning({ id: league.id });
    const [cl] = await db
      .insert(club)
      .values({ countryId: dk?.id ?? "", kind: "club" })
      .returning({ id: club.id });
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
    await db.insert(userJersey).values({
      userId: collector.id,
      clubId: cl?.id ?? "",
      seasonId: se?.id ?? "",
      type: "home",
      size: "m",
      condition: 7,
      private: true,
    });
  });

  beforeEach(clearAudit);

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("refuses without a session, for a Collector, a bad id and an unknown User", async () => {
    const anonymous = await app.inject({
      method: "GET",
      url: `/v1/admin/collectors/${collector.id}/export`,
    });
    expect(anonymous.statusCode).toBe(401);
    expect((await staffExport(staff.id, collector)).statusCode).toBe(403);
    expect((await staffExport("not-a-uuid")).statusCode).toBe(400);
    expect((await staffExport(UNKNOWN_ID)).statusCode).toBe(404);
    expect(await audit()).toEqual([]);
  });

  it("answers what the Collector's own export answers", async () => {
    const own = await app.inject({
      method: "GET",
      url: "/v1/identity/export",
      headers: { authorization: `Bearer ${collector.token}` },
    });
    expect(own.statusCode).toBe(200);

    const byStaff = await staffExport(collector.id);

    expect(byStaff.statusCode, byStaff.body).toBe(200);
    const body = identityExportSchema.parse(JSON.parse(byStaff.body));
    expect(body).toEqual(identityExportSchema.parse(JSON.parse(own.body)));
    expect(body).toMatchObject({ email: collector.email, fullName: "Bo Jensen" });
    expect(body.userJerseyIds).toHaveLength(1);
  });

  it("records each export with who exported whom, and no data from it", async () => {
    await staffExport(collector.id);
    await staffExport(collector.id);

    const records = await audit();
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      actor: { id: staff.id },
      action: "user.exported",
      target: { type: "user", id: collector.id },
      before: null,
      after: null,
    });
    expect(JSON.stringify(records)).not.toContain("+4512345678");
    expect(JSON.stringify(records)).not.toContain("Bo Jensen");
  });

  it("answers nothing when the record cannot be written", async () => {
    await pool.query(
      "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
    );
    let response: Awaited<ReturnType<typeof staffExport>>;
    try {
      response = await staffExport(collector.id);
    } finally {
      await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
    }

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain(collector.email);
    expect(response.body).not.toContain("Bo Jensen");
  });

  it("leaves the Collector's own export as it was, and unrecorded", async () => {
    const own = await app.inject({
      method: "GET",
      url: "/v1/identity/export",
      headers: { authorization: `Bearer ${collector.token}` },
    });

    expect(own.statusCode).toBe(200);
    expect(await audit()).toEqual([]);
  });
});
