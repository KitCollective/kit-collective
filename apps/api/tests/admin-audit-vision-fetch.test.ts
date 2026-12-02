import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminStaffAuditListSchema, identitySessionSchema } from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  externalId,
  league,
  resetDatabase,
  season,
  user,
  visionImprove,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FK_LISTING_INGEST } from "../dist/admin/fk-listing-ingest.js";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

/** The listing host. A fetch waits until the test lets it finish. */
const listing = {
  release: () => {},
  ingestClubSeason() {
    return new Promise<{ kitsUpserted: number; photosWritten: number }>((resolve) => {
      listing.release = () => resolve({ kitsUpserted: 1, photosWritten: 0 });
    });
  },
};

describe("Vision decisions and Fetch kits are audited", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: { id: string; email: string; token: string };
  let clubId: string;
  let seasonId: string;

  async function audit(query = "") {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/audit${query ? `?${query}` : ""}`,
      headers: { authorization: `Bearer ${staff.token}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  function decide(id: string, decision: "apply" | "dismiss") {
    return app.inject({
      method: "POST",
      url: `/v1/admin/vision/improve/${id}/${decision}`,
      headers: { authorization: `Bearer ${staff.token}` },
    });
  }

  async function propose(over: Partial<typeof visionImprove.$inferInsert> = {}) {
    const [row] = await db
      .insert(visionImprove)
      .values({
        kind: "alias",
        fingerprint: crypto.randomUUID(),
        text: "FCK",
        entityType: "club",
        entityId: clubId,
        ...over,
      })
      .returning();
    if (!row) {
      throw new Error("expected a Vision improve");
    }
    return row;
  }

  function fetchKits() {
    return app.inject({
      method: "POST",
      url: `/v1/admin/catalog/clubs/${clubId}/seasons/${seasonId}/kits/fetch`,
      headers: { authorization: `Bearer ${staff.token}` },
    });
  }

  async function clearAudit() {
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
  }

  async function refusingRecords<T>(call: () => Promise<T>): Promise<T> {
    await pool.query(
      "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
    );
    try {
      return await call();
    } finally {
      await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
    }
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(FK_LISTING_INGEST)
      .useValue(listing)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: "audit-vision-staff@example.com", password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    staff = {
      id: session.user.id,
      email: "audit-vision-staff@example.com",
      token: session.accessToken,
    };
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));

    const [denmark] = await db.insert(country).values({ iso3166: "DK" }).returning();
    const [superliga] = await db
      .insert(league)
      .values({ countryId: denmark?.id ?? "" })
      .returning();
    const [copenhagen] = await db
      .insert(club)
      .values({ countryId: denmark?.id ?? "" })
      .returning();
    const [twentyFour] = await db
      .insert(season)
      .values({
        leagueId: superliga?.id ?? "",
        label: "2024/25",
        startsOn: "2024-07-01",
        endsOn: "2025-06-30",
        calendarKind: "split_year",
      })
      .returning();
    clubId = copenhagen?.id ?? "";
    seasonId = twentyFour?.id ?? "";
    await db.insert(catalogLabel).values({
      entityType: "club",
      entityId: clubId,
      locale: "en",
      kind: "label",
      text: "FC Copenhagen",
      source: "seed",
    });
    await db
      .insert(externalId)
      .values({ entityType: "club", entityId: clubId, system: "transfermarkt", value: "190" });
  });

  beforeEach(async () => {
    await clearAudit();
  });

  afterAll(async () => {
    listing.release();
    await app.close();
    await pool.end();
  });

  describe("a Vision improve", () => {
    it("records an applied alias and the status before and after", async () => {
      const row = await propose({ text: "  FC Kbh  " });
      expect((await decide(row.id, "apply")).statusCode).toBe(200);

      expect(await audit()).toEqual([
        {
          id: expect.any(String),
          at: expect.any(String),
          actor: { id: staff.id, email: staff.email },
          action: "vision_improve.applied",
          target: { type: "vision_improve", id: row.id, label: null },
          before: { status: "proposed" },
          after: {
            status: "applied",
            aliasEntityType: "club",
            aliasEntityId: clubId,
            aliasText: "FC Kbh",
          },
          reason: null,
        },
      ]);
    });

    it("records the alias also when it was there already", async () => {
      await db.insert(catalogLabel).values({
        entityType: "club",
        entityId: clubId,
        locale: "da",
        kind: "alias",
        text: "Løverne",
        source: "seed",
      });
      const row = await propose({ text: "Løverne" });
      expect((await decide(row.id, "apply")).statusCode).toBe(200);

      const [record] = await audit();
      expect(record?.after).toEqual({
        status: "applied",
        aliasEntityType: "club",
        aliasEntityId: clubId,
        aliasText: "Løverne",
      });
    });

    it("records a noted seed without an alias", async () => {
      const row = await propose({
        kind: "seed",
        text: "Seed this club",
        entityType: null,
        entityId: null,
      });
      expect((await decide(row.id, "apply")).statusCode).toBe(200);

      const [record] = await audit();
      expect(record?.action).toBe("vision_improve.applied");
      expect(record?.after).toEqual({ status: "noted" });
    });

    it("records a dismissal", async () => {
      const row = await propose();
      expect((await decide(row.id, "dismiss")).statusCode).toBe(200);

      const [record] = await audit();
      expect(record).toMatchObject({
        action: "vision_improve.dismissed",
        target: { type: "vision_improve", id: row.id },
        before: { status: "proposed" },
        after: { status: "dismissed" },
      });
    });

    it.each(["apply", "dismiss"] as const)(
      "writes nothing when %s is refused",
      async (decision) => {
        const row = await propose({ status: "dismissed" });
        expect((await decide(row.id, decision)).statusCode).toBe(409);
        expect((await decide("550e8400-e29b-41d4-a716-446655440099", decision)).statusCode).toBe(
          404,
        );
        expect(await audit()).toEqual([]);
      },
    );

    it.each(["apply", "dismiss"] as const)(
      "leaves the improve proposed when the record of %s cannot be written",
      async (decision) => {
        const row = await propose({ text: `Refused ${decision}` });
        const response = await refusingRecords(() => decide(row.id, decision));
        expect(response.statusCode).toBe(500);

        const [after] = await db
          .select({ status: visionImprove.status })
          .from(visionImprove)
          .where(eq(visionImprove.id, row.id));
        expect(after?.status).toBe("proposed");
        const { rows } = await pool.query(
          "SELECT 1 FROM catalog_label WHERE kind = 'alias' AND text = $1",
          [`Refused ${decision}`],
        );
        expect(rows).toEqual([]);
      },
    );
  });

  describe("Fetch kits", () => {
    beforeEach(async () => {
      listing.release();
      await vi.waitFor(async () => {
        const { rows } = await pool.query("SELECT 1 FROM kit_fetch_run WHERE state = 'running'");
        expect(rows).toEqual([]);
      });
      await pool.query("DELETE FROM kit_fetch_run");
      await clearAudit();
    });

    it("records the club, the season and the run when a run starts", async () => {
      const started = await fetchKits();
      expect(started.statusCode).toBe(202);
      const runId = JSON.parse(started.body).id;

      expect(await audit()).toEqual([
        {
          id: expect.any(String),
          at: expect.any(String),
          actor: { id: staff.id, email: staff.email },
          action: "kit_fetch.started",
          target: { type: "club", id: clubId, label: null },
          before: null,
          after: { seasonId, runId },
          reason: null,
        },
      ]);
    });

    it("writes nothing for a start that receives the running run, nor when the run ends", async () => {
      const first = await fetchKits();
      const second = await fetchKits();
      expect(JSON.parse(second.body).id).toBe(JSON.parse(first.body).id);

      listing.release();
      await vi.waitFor(async () => {
        const { rows } = await pool.query("SELECT state FROM kit_fetch_run");
        expect(rows).toEqual([{ state: "succeeded" }]);
      });
      expect(await audit()).toHaveLength(1);
    });

    it("starts no run when the record cannot be written", async () => {
      const response = await refusingRecords(() => fetchKits());
      expect(response.statusCode).toBe(500);

      const { rows } = await pool.query("SELECT 1 FROM kit_fetch_run");
      expect(rows).toEqual([]);
    });

    it("filters to the club as target", async () => {
      await fetchKits();
      expect((await audit("targetType=club")).map((row) => row.action)).toEqual([
        "kit_fetch.started",
      ]);
    });
  });
});
