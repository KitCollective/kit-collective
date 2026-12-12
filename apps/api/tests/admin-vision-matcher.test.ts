import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminCatalogAliasListSchema,
  adminVisionImproveListSchema,
  adminVisionLabelListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  resetDatabase,
  season,
  staffAudit,
  user,
  userJersey,
  userJerseyPhoto,
  visionImprove,
  visionLog,
} from "@kit/db";
import type { VisionEvalClass } from "@kit/domain";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const FCK = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const BRONDBY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const MISSING = "550e8400-e29b-41d4-a716-446655440099";
const DAY = 24 * 60 * 60 * 1000;
const ALL_HITS = {
  side: true,
  season: true,
  type: true,
  catalogKitId: true,
  player: true,
  patch: true,
};

const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

describe("The Vision Matcher: Saves, proposals, and an applied alias on the team's page", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staffToken: string;
  let staffId: string;
  let staffHandle: string;
  let collectorId: string;
  let seasonId: string;

  const send = (method: "GET" | "POST", url: string, payload?: Record<string, string>) =>
    app.inject({
      method,
      url: `/v1${url}`,
      headers: { authorization: `Bearer ${staffToken}` },
      ...(payload === undefined ? {} : { payload }),
    });

  async function read<T>(url: string, schema: { parse: (body: unknown) => T }): Promise<T> {
    const response = await send("GET", url);
    expect(response.statusCode, response.body).toBe(200);
    return schema.parse(JSON.parse(response.body));
  }

  async function save(evalClass: VisionEvalClass, createdAt: Date, userJerseyId?: string) {
    const [row] = await db
      .insert(visionLog)
      .values({
        userId: collectorId,
        kind: "identity",
        status: "ready",
        evalClass,
        userJerseyId,
        suggestedClubId: BRONDBY,
        suggestedSeasonId: seasonId,
        suggestedType: "away",
        selectedClubId: FCK,
        selectedSeasonId: seasonId,
        selectedType: "home",
        fieldHits: JSON.stringify({ ...ALL_HITS, side: false, type: false }),
        createdAt,
      })
      .returning();
    if (!row) {
      throw new Error("expected a Save");
    }
    return row;
  }

  async function propose(over: Partial<typeof visionImprove.$inferInsert>) {
    const [row] = await db
      .insert(visionImprove)
      .values({
        kind: "alias",
        fingerprint: crypto.randomUUID(),
        text: "FCK",
        entityType: "club",
        entityId: FCK,
        ...over,
      })
      .returning();
    if (!row) {
      throw new Error("expected a proposal");
    }
    return row;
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
    const register = async (email: string) => {
      const response = await app.inject({
        method: "POST",
        url: "/v1/identity/register",
        payload: { email, password: "password123" },
      });
      return identitySessionSchema.parse(JSON.parse(response.body));
    };
    const staff = await register("vision-matcher-staff@example.com");
    staffToken = staff.accessToken;
    staffId = staff.user.id;
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staffId));
    const [stored] = await db
      .select({ handle: user.handle })
      .from(user)
      .where(eq(user.id, staffId));
    staffHandle = stored?.handle ?? "";
    collectorId = (await register("vision-matcher-collector@example.com")).user.id;

    const [denmark] = await db.insert(country).values({ iso3166: "DK" }).returning();
    if (!denmark) {
      throw new Error("expected a country");
    }
    await db.insert(club).values([
      { id: FCK, countryId: denmark.id, kind: "club" },
      { id: BRONDBY, countryId: denmark.id, kind: "club" },
    ]);
    const [current] = await db
      .insert(season)
      .values({
        label: "2024/25",
        startsOn: "2024-07-01",
        endsOn: "2025-06-30",
        calendarKind: "split_year",
      })
      .returning();
    if (!current) {
      throw new Error("expected a season");
    }
    seasonId = current.id;
  });

  beforeEach(async () => {
    await db.delete(visionImprove);
    await db.delete(visionLog);
    await db.delete(userJerseyPhoto);
    await db.delete(userJersey);
    await db.delete(catalogLabel);
    // The audit log refuses a delete; the test lifts that for its own reset only.
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
    await db.insert(catalogLabel).values([
      { entityType: "club", entityId: FCK, locale: "en", kind: "label", text: "F.C. København" },
      { entityType: "club", entityId: BRONDBY, locale: "en", kind: "label", text: "Brøndby IF" },
    ]);
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  describe("Saves", () => {
    beforeEach(async () => {
      for (const [evalClass, days] of [
        ["accepted", 1],
        ["alias", 2],
        ["coverage", 3],
        ["coverage", 4],
        ["coverage", 5],
        ["model", 6],
        ["model", 29],
        ["transport", 31],
      ] as const) {
        await save(evalClass, daysAgo(days));
      }
    });

    it("ranks the misses of the last 30 days, most first, leaving out Accepted and older Saves", async () => {
      const list = await read("/admin/vision/labels", adminVisionLabelListSchema);
      expect(list.misses).toEqual([
        { class: "coverage", count: 3 },
        { class: "model", count: 2 },
        { class: "alias", count: 1 },
      ]);
    });

    it("counts every outcome, and filters by one without changing the counts", async () => {
      const list = await read("/admin/vision/labels?class=coverage", adminVisionLabelListSchema);
      expect(list.total).toBe(3);
      expect(list.totalAll).toBe(8);
      expect(list.views.saves).toBe(8);
      expect(list.rows.map((row) => row.class)).toEqual(["coverage", "coverage", "coverage"]);
      expect(list.facets.outcome).toEqual([
        { value: "accepted", count: 1 },
        { value: "alias", count: 1 },
        { value: "coverage", count: 3 },
        { value: "model", count: 2 },
        { value: "transport", count: 1 },
      ]);
    });

    it("names what was saved and what was suggested, and which fields were right", async () => {
      const list = await read("/admin/vision/labels?class=alias", adminVisionLabelListSchema);
      expect(list.rows[0]).toMatchObject({
        selected: { clubLabel: "F.C. København", seasonLabel: "2024/25", type: "home" },
        suggested: { clubLabel: "Brøndby IF", seasonLabel: "2024/25", type: "away" },
        fieldHits: { side: false, season: true, type: false },
        userJersey: null,
        photoPath: null,
      });
    });

    it("leads a Save with its jersey's first photo", async () => {
      await db.delete(visionLog);
      const [jersey] = await db
        .insert(userJersey)
        .values({
          userId: collectorId,
          clubId: FCK,
          seasonId,
          type: "home",
          size: "m",
          condition: 8,
        })
        .returning();
      if (!jersey) {
        throw new Error("expected a jersey");
      }
      const [first] = await db
        .insert(userJerseyPhoto)
        .values({
          userJerseyId: jersey.id,
          objectKey: "front.jpg",
          role: "front",
          source: "camera",
          createdAt: daysAgo(2),
        })
        .returning();
      await db.insert(userJerseyPhoto).values({
        userJerseyId: jersey.id,
        objectKey: "back.jpg",
        role: "back",
        source: "camera",
        createdAt: daysAgo(1),
      });
      await save("accepted", daysAgo(1), jersey.id);

      const list = await read("/admin/vision/labels", adminVisionLabelListSchema);
      expect(list.rows[0]?.userJersey).toEqual({ id: jersey.id, userId: collectorId });
      expect(list.rows[0]?.photoPath).toBe(
        `/admin/collectors/${collectorId}/jerseys/${jersey.id}/photos/${first?.id}?variant=grid`,
      );
    });

    it("counts the Saves and the open proposals for the two views", async () => {
      await propose({ status: "proposed" });
      await propose({ status: "dismissed" });
      const list = await read("/admin/vision/labels", adminVisionLabelListSchema);
      expect(list.views).toEqual({ saves: 8, proposals: 1, failed: 0 });
    });
  });

  describe("Proposals", () => {
    beforeEach(async () => {
      // Seen last, so only the count puts seed-7 before it.
      await propose({ fingerprint: "alias-2", count: 2, updatedAt: new Date(Date.now() + 60_000) });
      await propose({ fingerprint: "seed-7", kind: "seed", count: 7 });
      await propose({ fingerprint: "prompt-4", kind: "prompt", count: 4, status: "noted" });
      await propose({ fingerprint: "alias-9", count: 9, status: "dismissed" });
    });

    it("lists the open ones, most Saves seen in first, with each state counted", async () => {
      const list = await read("/admin/vision/improve", adminVisionImproveListSchema);
      expect(list.rows.map((row) => row.fingerprint)).toEqual(["seed-7", "alias-2"]);
      expect(list.total).toBe(2);
      expect(list.totalAll).toBe(4);
      expect(list.views).toEqual({ saves: 0, proposals: 2, failed: 0 });
      expect(list.facets.status).toEqual([
        { value: "proposed", count: 2 },
        { value: "dismissed", count: 1 },
        { value: "noted", count: 1 },
      ]);
    });

    it("lists the closed ones of one state", async () => {
      const list = await read(
        "/admin/vision/improve?status=dismissed",
        adminVisionImproveListSchema,
      );
      expect(list.rows.map((row) => row.fingerprint)).toEqual(["alias-9"]);
    });

    it("keeps the reason of a decision in the audit log", async () => {
      const [open] = await db
        .select()
        .from(visionImprove)
        .where(eq(visionImprove.fingerprint, "seed-7"));
      const response = await send("POST", `/admin/vision/improve/${open?.id}/dismiss`, {
        reason: "Already seeded",
      });
      expect(response.statusCode, response.body).toBe(200);
      const [record] = await db.select().from(staffAudit);
      expect(record).toMatchObject({
        action: "vision_improve.dismissed",
        reason: "Already seeded",
      });
    });

    it("keeps the reason of an Apply in the audit log", async () => {
      const [open] = await db
        .select()
        .from(visionImprove)
        .where(eq(visionImprove.fingerprint, "alias-2"));
      const response = await send("POST", `/admin/vision/improve/${open?.id}/apply`, {
        reason: "Common nickname",
      });
      expect(response.statusCode, response.body).toBe(200);
      const [record] = await db.select().from(staffAudit);
      expect(record).toMatchObject({
        action: "vision_improve.applied",
        reason: "Common nickname",
      });
    });

    it("refuses a reason that is empty", async () => {
      const [open] = await db
        .select()
        .from(visionImprove)
        .where(eq(visionImprove.fingerprint, "seed-7"));
      const response = await send("POST", `/admin/vision/improve/${open?.id}/apply`, {
        reason: " ",
      });
      expect(response.statusCode).toBe(400);
    });
  });

  describe("an alias on the team's page", () => {
    const aliasesOf = (clubId: string) =>
      read(`/admin/catalog/clubs/${clubId}/aliases`, adminCatalogAliasListSchema);

    async function applied() {
      const proposal = await propose({});
      const response = await send("POST", `/admin/vision/improve/${proposal.id}/apply`, {
        reason: "Common nickname",
      });
      expect(response.statusCode, response.body).toBe(200);
      const [alias] = await db
        .select()
        .from(catalogLabel)
        .where(and(eq(catalogLabel.kind, "alias"), eq(catalogLabel.text, "FCK")));
      if (!alias) {
        throw new Error("expected the alias");
      }
      return alias;
    }

    it("shows an applied alias with who applied it, beside a seeded one", async () => {
      await db.insert(catalogLabel).values({
        entityType: "club",
        entityId: FCK,
        locale: "da",
        kind: "alias",
        text: "Kjøbenhavn",
      });
      await applied();

      const list = await aliasesOf(FCK);
      expect(list.rows).toEqual([
        expect.objectContaining({
          text: "FCK",
          locale: "en",
          source: "admin",
          appliedBy: expect.objectContaining({
            id: staffId,
            handle: staffHandle,
            email: "vision-matcher-staff@example.com",
          }),
        }),
        expect.objectContaining({ text: "Kjøbenhavn", source: "seed", appliedBy: null }),
      ]);
      expect(await aliasesOf(BRONDBY)).toEqual({ rows: [] });
    });

    it("names who applied it last when it was applied twice", async () => {
      await applied();
      const [other] = await db
        .insert(user)
        .values({
          email: "second-staff@example.com",
          passwordHash: "x",
          handle: "second_staff",
          role: "admin",
        })
        .returning();
      await db.insert(staffAudit).values({
        actorId: other?.id ?? MISSING,
        action: "vision_improve.applied",
        targetType: "vision_improve",
        targetId: MISSING,
        after: { status: "applied", aliasEntityType: "club", aliasEntityId: FCK, aliasText: "FCK" },
      });
      const list = await aliasesOf(FCK);
      expect(list.rows[0]?.appliedBy?.handle).toBe("second_staff");
    });

    it("keeps a seeded alias seeded when a proposal applies the same alias", async () => {
      await db.insert(catalogLabel).values({
        entityType: "club",
        entityId: FCK,
        locale: "en",
        kind: "alias",
        text: "FCK",
      });
      await applied();
      expect((await aliasesOf(FCK)).rows).toEqual([
        expect.objectContaining({ text: "FCK", source: "seed", appliedBy: null }),
      ]);
    });

    it("does not credit an alias of another team with the same spelling", async () => {
      await applied();
      await db.insert(catalogLabel).values({
        entityType: "club",
        entityId: BRONDBY,
        locale: "en",
        kind: "alias",
        text: "FCK",
        source: "admin",
      });
      const list = await aliasesOf(BRONDBY);
      expect(list.rows).toEqual([expect.objectContaining({ text: "FCK", appliedBy: null })]);
    });

    it("removes an applied alias with a reason, and records it", async () => {
      const alias = await applied();
      const response = await send(
        "POST",
        `/admin/catalog/clubs/${FCK}/aliases/${alias.id}/remove`,
        { reason: "Means another club" },
      );
      expect(response.statusCode, response.body).toBe(200);
      expect(adminCatalogAliasListSchema.parse(JSON.parse(response.body))).toEqual({ rows: [] });
      expect(await aliasesOf(FCK)).toEqual({ rows: [] });
      const [record] = await db
        .select()
        .from(staffAudit)
        .where(eq(staffAudit.action, "catalog_alias.removed"));
      expect(record).toMatchObject({
        actorId: staffId,
        targetType: "club",
        targetId: FCK,
        before: { aliasText: "FCK", locale: "en" },
        after: null,
        reason: "Means another club",
      });
    });

    it("refuses to remove without a reason", async () => {
      const alias = await applied();
      const response = await send(
        "POST",
        `/admin/catalog/clubs/${FCK}/aliases/${alias.id}/remove`,
        { reason: "" },
      );
      expect(response.statusCode).toBe(400);
      expect((await aliasesOf(FCK)).rows).toHaveLength(1);
    });

    it("refuses to remove a seeded alias, which the next seed run brings back", async () => {
      const [seeded] = await db
        .insert(catalogLabel)
        .values({ entityType: "club", entityId: FCK, locale: "da", kind: "alias", text: "Kbh" })
        .returning();
      const response = await send(
        "POST",
        `/admin/catalog/clubs/${FCK}/aliases/${seeded?.id}/remove`,
        { reason: "Wrong" },
      );
      expect(response.statusCode).toBe(409);
      expect((await aliasesOf(FCK)).rows).toHaveLength(1);
    });

    it("answers 404 for an alias of another team, a name that is not an alias, or no team", async () => {
      const alias = await applied();
      const [name] = await db
        .select()
        .from(catalogLabel)
        .where(and(eq(catalogLabel.entityId, FCK), eq(catalogLabel.kind, "label")));
      for (const url of [
        `/admin/catalog/clubs/${BRONDBY}/aliases/${alias.id}/remove`,
        `/admin/catalog/clubs/${FCK}/aliases/${name?.id}/remove`,
        `/admin/catalog/clubs/${FCK}/aliases/${MISSING}/remove`,
      ]) {
        expect((await send("POST", url, { reason: "Wrong" })).statusCode, url).toBe(404);
      }
      expect((await send("GET", `/admin/catalog/clubs/${MISSING}/aliases`)).statusCode).toBe(404);
      expect((await aliasesOf(FCK)).rows).toHaveLength(1);
    });

    it("is for Staff only", async () => {
      const response = await app.inject({
        method: "GET",
        url: `/v1/admin/catalog/clubs/${FCK}/aliases`,
      });
      expect(response.statusCode).toBe(401);
    });
  });
});
