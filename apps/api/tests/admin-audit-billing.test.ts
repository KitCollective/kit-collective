import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminStaffAuditListSchema, identitySessionSchema, offerSchema } from "@kit/api-contract";
import { createDb, entitlement, resetDatabase, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { waitForBlockedQueries } from "./helpers/blocked-queries.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const OFFER_REASON = "Price test for the spring";

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

type Account = { id: string; email: string; token: string };
type OfferBody = {
  monthProductId: string;
  yearProductId: string;
  trialEnabled: boolean;
  trialDays: number;
};

describe("Comp and Offer changes are audited", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let collector: Account;
  let target: Account;
  let offerId: string;
  let liveOffer: OfferBody;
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

  function comp(userId: string, expires: string, as: Account = staff) {
    return app.inject({
      method: "PATCH",
      url: `/v1/admin/collectors/${userId}/entitlement/comp`,
      headers: { authorization: `Bearer ${as.token}` },
      payload: { expires },
    });
  }

  function patchOffer(body: OfferBody, as: Account = staff) {
    return app.inject({
      method: "PATCH",
      url: "/v1/admin/billing/offer",
      headers: { authorization: `Bearer ${as.token}` },
      // Ticket 50: every Offer change carries a reason.
      payload: { ...body, reason: OFFER_REASON },
    });
  }

  async function audit(query = "") {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/audit${query ? `?${query}` : ""}`,
      headers: { authorization: `Bearer ${staff.token}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return adminStaffAuditListSchema.parse(JSON.parse(response.body));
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

    staff = await register("audit-billing-staff@example.com");
    collector = await register("audit-billing-collector@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    const { rows } = await pool.query<{ id: string }>("SELECT id FROM offer");
    offerId = rows[0]?.id ?? "";
    const offer = await app.inject({
      method: "GET",
      url: "/v1/admin/billing/offer",
      headers: { authorization: `Bearer ${staff.token}` },
    });
    liveOffer = offerSchema.parse(JSON.parse(offer.body));
  });

  beforeEach(async () => {
    counter += 1;
    target = await register(`audit-billing-target-${counter}@example.com`);
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
    await patchOffer(liveOffer);
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe("a Comp", () => {
    it("records the Entitlement before and after, with the Collector as target", async () => {
      const first = inDays(10);
      const second = inDays(20);
      expect((await comp(target.id, first)).statusCode).toBe(200);
      expect((await comp(target.id, second)).statusCode).toBe(200);

      const { rows } = await audit();
      expect(rows).toEqual([
        {
          id: expect.any(String),
          at: expect.any(String),
          actor: { id: staff.id, email: staff.email },
          action: "entitlement.comp_granted",
          target: { type: "user", id: target.id, label: target.email },
          before: { source: "comp", expires: first },
          after: { source: "comp", expires: second },
          reason: null,
        },
        expect.objectContaining({
          before: { source: null, expires: null },
          after: { source: "comp", expires: first },
        }),
      ]);
    });

    it("records what it replaced", async () => {
      const ended = new Date(Date.now() - 86_400_000);
      await db
        .insert(entitlement)
        .values({ userId: target.id, source: "iap_apple", expires: ended });
      expect((await comp(target.id, inDays(5))).statusCode).toBe(200);

      const [row] = (await audit()).rows;
      expect(row?.before).toEqual({ source: "iap_apple", expires: ended.toISOString() });
    });

    it.each([
      ["a live store plan", 409],
      ["a past date", 400],
      ["an unknown Collector", 404],
      ["a Collector caller", 403],
    ])("writes nothing for %s", async (name, status) => {
      if (name === "a live store plan") {
        await db
          .insert(entitlement)
          .values({ userId: target.id, source: "iap_google", expires: new Date(inDays(30)) });
      }
      const response =
        name === "a past date"
          ? await comp(target.id, inDays(-1))
          : name === "an unknown Collector"
            ? await comp("550e8400-e29b-41d4-a716-446655440099", inDays(5))
            : name === "a Collector caller"
              ? await comp(target.id, inDays(5), collector)
              : await comp(target.id, inDays(5));
      expect(response.statusCode).toBe(status);
      expect((await audit()).total).toBe(0);
    });

    it("chains two Comps that arrive at the same moment", async () => {
      // Hold an uncommitted Entitlement, so both Comps have read before either can write.
      const gate = await pool.connect();
      try {
        await gate.query("BEGIN");
        await gate.query(
          "INSERT INTO entitlement (user_id, source, expires) VALUES ($1, 'comp', now() + interval '1 day')",
          [target.id],
        );
        const running = Promise.all([comp(target.id, inDays(7)), comp(target.id, inDays(8))]);
        await waitForBlockedQueries(pool, 2);
        await gate.query("ROLLBACK");
        const answers = await running;
        expect(answers.map((answer) => answer.statusCode)).toEqual([200, 200]);
      } finally {
        gate.release();
      }

      const [newest, oldest] = (await audit()).rows;
      expect(oldest?.before).toEqual({ source: null, expires: null });
      expect(newest?.before).toEqual(oldest?.after);
      const [row] = await db
        .select({ expires: entitlement.expires })
        .from(entitlement)
        .where(eq(entitlement.userId, target.id));
      expect(newest?.after).toEqual({ source: "comp", expires: row?.expires?.toISOString() });
    });

    it("writes nothing for a Comp that changes nothing", async () => {
      const expires = inDays(9);
      await comp(target.id, expires);
      expect((await comp(target.id, expires)).statusCode).toBe(200);
      expect((await audit()).total).toBe(1);
    });

    it("does not grant the Comp when the record cannot be written", async () => {
      await pool.query(
        "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
      );
      try {
        expect((await comp(target.id, inDays(5))).statusCode).toBe(500);
      } finally {
        await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
      }
      const rows = await db.select().from(entitlement).where(eq(entitlement.userId, target.id));
      expect(rows).toEqual([]);
    });
  });

  describe("an Offer change", () => {
    it("records only the fields that changed", async () => {
      const response = await patchOffer({
        ...liveOffer,
        trialEnabled: !liveOffer.trialEnabled,
        trialDays: 14,
      });
      expect(response.statusCode).toBe(200);

      const { rows } = await audit();
      expect(rows).toEqual([
        {
          id: expect.any(String),
          at: expect.any(String),
          actor: { id: staff.id, email: staff.email },
          action: "offer.changed",
          target: { type: "offer", id: offerId, label: null },
          before: { trialEnabled: liveOffer.trialEnabled, trialDays: liveOffer.trialDays },
          after: { trialEnabled: !liveOffer.trialEnabled, trialDays: 14 },
          reason: OFFER_REASON,
        },
      ]);
    });

    it("records a changed product id", async () => {
      await patchOffer({ ...liveOffer, yearProductId: "kc.year.2027" });
      const [row] = (await audit()).rows;
      expect(row?.before).toEqual({ yearProductId: liveOffer.yearProductId });
      expect(row?.after).toEqual({ yearProductId: "kc.year.2027" });
    });

    it.each([
      // Ticket 50: an unchanged Offer cannot be saved.
      ["nothing changes", () => patchOffer(liveOffer), 400],
      ["a bad body", () => patchOffer({ ...liveOffer, trialDays: -1 }), 400],
      ["a Collector caller", () => patchOffer(liveOffer, collector), 403],
    ])("writes nothing when %s", async (_case, change, status) => {
      expect((await change()).statusCode).toBe(status);
      expect((await audit()).total).toBe(0);
    });

    it("chains two changes that arrive at the same moment", async () => {
      const gate = await pool.connect();
      try {
        await gate.query("BEGIN");
        await gate.query("SELECT id FROM offer FOR UPDATE");
        const running = Promise.all([
          patchOffer({ ...liveOffer, trialDays: 40 }),
          patchOffer({ ...liveOffer, trialDays: 50 }),
        ]);
        await waitForBlockedQueries(pool, 2);
        await gate.query("COMMIT");
        const answers = await running;
        expect(answers.map((answer) => answer.statusCode)).toEqual([200, 200]);
      } finally {
        gate.release();
      }

      const [newest, oldest] = (await audit()).rows;
      expect(oldest?.before).toEqual({ trialDays: liveOffer.trialDays });
      expect(newest?.before).toEqual(oldest?.after);
    });

    it("does not change the Offer when the record cannot be written", async () => {
      await pool.query(
        "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
      );
      try {
        expect((await patchOffer({ ...liveOffer, trialDays: 99 })).statusCode).toBe(500);
      } finally {
        await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
      }
      const { rows } = await pool.query<{ trial_days: number }>("SELECT trial_days FROM offer");
      expect(rows[0]?.trial_days).toBe(liveOffer.trialDays);
    });
  });

  it("filters by action and by target type", async () => {
    await comp(target.id, inDays(5));
    await patchOffer({ ...liveOffer, trialDays: 30 });

    const actions = async (query: string) => (await audit(query)).rows.map((row) => row.action);
    expect(await actions("action=offer.changed")).toEqual(["offer.changed"]);
    expect(await actions("action=entitlement.comp_granted")).toEqual(["entitlement.comp_granted"]);
    expect(await actions("targetType=offer")).toEqual(["offer.changed"]);
    expect(await actions("targetType=user")).toEqual(["entitlement.comp_granted"]);
    expect(await actions(`targetId=${offerId}`)).toEqual(["offer.changed"]);
  });
});
