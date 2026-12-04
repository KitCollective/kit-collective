import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  type AdminOffer,
  adminOfferSchema,
  adminStaffAuditListSchema,
  identitySessionSchema,
  type Offer,
} from "@kit/api-contract";
import { createDb, entitlement, resetDatabase, user } from "@kit/db";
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

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

type Account = { id: string; email: string; token: string };

describe("The Offer place in Admin (ticket 50)", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let otherStaff: Account;
  let collector: Account;
  let liveOffer: Offer;
  let counter = 0;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  function read(as: Account = staff) {
    return app.inject({
      method: "GET",
      url: "/v1/admin/billing/offer/overview",
      headers: { authorization: `Bearer ${as.token}` },
    });
  }

  async function overview(): Promise<AdminOffer> {
    const response = await read();
    expect(response.statusCode, response.body).toBe(200);
    return adminOfferSchema.parse(JSON.parse(response.body));
  }

  function change(body: Offer & { reason?: string }, as: Account = staff) {
    return app.inject({
      method: "PATCH",
      url: "/v1/admin/billing/offer",
      headers: { authorization: `Bearer ${as.token}` },
      payload: body,
    });
  }

  async function auditRows() {
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/audit?action=offer.changed",
      headers: { authorization: `Bearer ${staff.token}` },
    });
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  async function clearAudit() {
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
  }

  async function withEntitlement(
    source: "iap_apple" | "iap_google" | "trial" | "comp" | null,
    expires: Date | null,
  ) {
    counter += 1;
    const holder = await register(`offer-holder-${counter}@example.com`);
    await db.insert(entitlement).values({ userId: holder.id, source, expires });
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

    staff = await register("offer-staff@example.com");
    otherStaff = await register("offer-other-staff@example.com");
    collector = await register("offer-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    await db.update(user).set({ role: "admin" }).where(eq(user.id, otherStaff.id));
    liveOffer = (await overview()).offer;
  });

  beforeEach(async () => {
    await pool.query(
      "UPDATE offer SET month_product_id = $1, year_product_id = $2, trial_enabled = $3, trial_days = $4",
      [
        liveOffer.monthProductId,
        liveOffer.yearProductId,
        liveOffer.trialEnabled,
        liveOffer.trialDays,
      ],
    );
    await clearAudit();
    await pool.query("DELETE FROM entitlement");
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe("reading it", () => {
    it("refuses anyone who is not Staff", async () => {
      expect((await read(collector)).statusCode).toBe(403);
      const anonymous = await app.inject({
        method: "GET",
        url: "/v1/admin/billing/offer/overview",
      });
      expect(anonymous.statusCode).toBe(401);
    });

    it("shows the Offer, no change yet, and store notifications as not connected", async () => {
      expect(await overview()).toEqual({
        offer: liveOffer,
        lastChanges: {
          monthProductId: null,
          yearProductId: null,
          trialEnabled: null,
          trialDays: null,
        },
        collectorsOnOffer: 0,
        storeNotifications: "not_connected",
      });
    });

    it("counts the Collectors with a live Entitlement from a store product or the trial", async () => {
      await withEntitlement("iap_apple", inDays(30));
      await withEntitlement("iap_google", inDays(300));
      await withEntitlement("trial", inDays(2));
      await withEntitlement("iap_apple", null);
      // Not on the Offer: a Comp, an ended plan, an ended trial and no plan at all.
      await withEntitlement("comp", inDays(30));
      await withEntitlement("iap_google", inDays(-1));
      await withEntitlement("trial", inDays(-2));
      await withEntitlement(null, null);

      expect((await overview()).collectorsOnOffer).toBe(4);
    });
  });

  describe("changing it", () => {
    it("records both values and the reason, and answers with the Offer place", async () => {
      const response = await change({
        ...liveOffer,
        yearProductId: "kc.year.2027",
        reason: "  New year price tier  ",
      });
      expect(response.statusCode, response.body).toBe(200);
      const answered = adminOfferSchema.parse(JSON.parse(response.body));
      expect(answered.offer).toEqual({ ...liveOffer, yearProductId: "kc.year.2027" });
      expect(answered.lastChanges.yearProductId?.by).toEqual({ id: staff.id, email: staff.email });

      expect(await auditRows()).toEqual([
        expect.objectContaining({
          actor: { id: staff.id, email: staff.email },
          action: "offer.changed",
          before: { yearProductId: liveOffer.yearProductId },
          after: { yearProductId: "kc.year.2027" },
          reason: "New year price tier",
        }),
      ]);
      expect((await overview()).offer.yearProductId).toBe("kc.year.2027");
    });

    it("says who changed each field last, and when", async () => {
      await change({ ...liveOffer, monthProductId: "kc.month.a", reason: "First" });
      await change(
        { ...liveOffer, monthProductId: "kc.month.b", trialDays: 11, reason: "Second" },
        otherStaff,
      );
      const [newest] = await auditRows();

      const { lastChanges } = await overview();
      expect(lastChanges).toEqual({
        monthProductId: { at: newest?.at, by: { id: otherStaff.id, email: otherStaff.email } },
        yearProductId: null,
        trialEnabled: null,
        trialDays: { at: newest?.at, by: { id: otherStaff.id, email: otherStaff.email } },
      });

      await change({
        ...liveOffer,
        monthProductId: "kc.month.b",
        trialEnabled: !liveOffer.trialEnabled,
        trialDays: 11,
        reason: "Third",
      });
      const after = await overview();
      expect(after.lastChanges.trialEnabled?.by.id).toBe(staff.id);
      expect(after.lastChanges.monthProductId?.by.id).toBe(otherStaff.id);
      expect(after.lastChanges.trialDays?.by.id).toBe(otherStaff.id);
    });

    it("names the Staff member by their e-mail as it is now", async () => {
      await change({ ...liveOffer, trialDays: 21, reason: "Longer trial" }, otherStaff);
      await pool.query('UPDATE "user" SET email = $1 WHERE id = $2', [
        "offer-other-staff-renamed@example.com",
        otherStaff.id,
      ]);
      expect((await overview()).lastChanges.trialDays?.by).toEqual({
        id: otherStaff.id,
        email: "offer-other-staff-renamed@example.com",
      });
    });

    it.each([
      ["no reason", () => change({ ...liveOffer, trialDays: 8 })],
      ["a reason of only spaces", () => change({ ...liveOffer, trialDays: 8, reason: "   " })],
      [
        "a reason over 500 characters",
        () => change({ ...liveOffer, trialDays: 8, reason: "x".repeat(501) }),
      ],
      ["an unchanged Offer", () => change({ ...liveOffer, reason: "Nothing new" })],
    ])("refuses %s and changes nothing", async (_case, send) => {
      const response = await send();
      expect(response.statusCode).toBe(400);
      expect(await auditRows()).toEqual([]);
      expect((await overview()).offer).toEqual(liveOffer);
    });

    it("says why an unchanged Offer is refused", async () => {
      const response = await change({ ...liveOffer, reason: "Nothing new" });
      expect(JSON.parse(response.body).message).toBe(
        "Nothing to change: the Offer already has these values",
      );
    });

    it("refuses a Collector", async () => {
      const response = await change({ ...liveOffer, trialDays: 8, reason: "Mine now" }, collector);
      expect(response.statusCode).toBe(403);
      expect(await auditRows()).toEqual([]);
    });
  });
});
