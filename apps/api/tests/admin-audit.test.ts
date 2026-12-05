import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminStaffAuditListSchema, identitySessionSchema } from "@kit/api-contract";
import { createDb, resetDatabase, user } from "@kit/db";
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

const UNKNOWN = "550e8400-e29b-41d4-a716-446655440099";

type Account = { id: string; email: string; token: string };

describe("The Staff audit log", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let owner: Account;
  let second: Account;
  let collector: Account;
  let other: Account;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  function setRole(actor: Account, targetId: string, role: "admin" | "user") {
    return app.inject({
      method: "PATCH",
      url: `/v1/admin/collectors/${targetId}/role`,
      headers: { authorization: `Bearer ${actor.token}` },
      payload: { role },
    });
  }

  async function read(query = "", as: Account | null = owner) {
    return app.inject({
      method: "GET",
      url: `/v1/admin/audit${query ? `?${query}` : ""}`,
      headers: as ? { authorization: `Bearer ${as.token}` } : {},
    });
  }

  async function audit(query = "") {
    const response = await read(query);
    expect(response.statusCode, response.body).toBe(200);
    return adminStaffAuditListSchema.parse(JSON.parse(response.body));
  }

  type StoredRow = {
    id: string;
    actor_id: string;
    target_id: string | null;
    before: object | null;
    after: object | null;
    reason: string | null;
  };
  const stored = async () =>
    (
      await pool.query<StoredRow>(
        "SELECT id, actor_id, target_id, before, after, reason FROM staff_audit ORDER BY at, id",
      )
    ).rows;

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

    owner = await register("audit-owner@example.com");
    second = await register("audit-second@example.com");
    collector = await register("audit-collector@example.com");
    other = await register("audit-other@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, owner.id));
  });

  beforeEach(async () => {
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
    await db.update(user).set({ role: "user" }).where(eq(user.id, second.id));
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("records who granted and removed Staff access, newest first", async () => {
    expect((await setRole(owner, second.id, "admin")).statusCode).toBe(200);
    expect((await setRole(owner, second.id, "user")).statusCode).toBe(200);

    const { rows, total } = await audit();
    expect(total).toBe(2);
    expect(rows).toEqual([
      {
        id: expect.any(String),
        at: expect.any(String),
        actor: { id: owner.id, email: owner.email },
        action: "staff_access.changed",
        target: { type: "user", id: second.id, label: second.email },
        before: { role: "admin" },
        after: { role: "user" },
        reason: null,
      },
      expect.objectContaining({ before: { role: "user" }, after: { role: "admin" } }),
    ]);
    expect(Date.parse(rows[0]?.at ?? "")).toBeGreaterThanOrEqual(Date.parse(rows[1]?.at ?? ""));
  });

  it("keeps e-mail addresses out of what is stored", async () => {
    await setRole(owner, second.id, "admin");

    const [row] = await stored();
    expect(JSON.stringify({ before: row?.before, after: row?.after })).not.toContain("@");
    expect(
      Object.values(row ?? {})
        .map(String)
        .join(" "),
    ).not.toContain(second.email);
  });

  it.each([
    ["a self-demote", () => setRole(owner, owner.id, "user"), 409],
    ["an unknown User", () => setRole(owner, UNKNOWN, "admin"), 404],
    [
      "a bad body",
      () =>
        app.inject({
          method: "PATCH",
          url: `/v1/admin/collectors/${second.id}/role`,
          headers: { authorization: `Bearer ${owner.token}` },
          payload: { role: "owner" },
        }),
      400,
    ],
    ["a Collector", () => setRole(collector, second.id, "admin"), 403],
  ])("writes nothing for %s", async (_case, change, status) => {
    expect((await change()).statusCode).toBe(status);
    expect(await stored()).toEqual([]);
  });

  it("writes nothing when the role does not change", async () => {
    expect((await setRole(owner, collector.id, "user")).statusCode).toBe(200);
    expect(await stored()).toEqual([]);
  });

  it("does not change the role when the record cannot be written", async () => {
    await pool.query(
      "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
    );
    try {
      expect((await setRole(owner, second.id, "admin")).statusCode).toBe(500);
    } finally {
      await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
    }
    const [row] = await db.select({ role: user.role }).from(user).where(eq(user.id, second.id));
    expect(row?.role).toBe("user");
  });

  it("filters by actor, action, target type and target id, and pages", async () => {
    await setRole(owner, second.id, "admin");
    await setRole(second, other.id, "admin");
    await setRole(owner, other.id, "user");

    const ids = async (query: string) => (await audit(query)).rows.map((row) => row.target.id);
    expect(await ids(`actorId=${second.id}`)).toEqual([other.id]);
    expect(await ids(`targetId=${other.id}`)).toEqual([other.id, other.id]);
    expect(await ids(`targetType=user&targetId=${second.id}`)).toEqual([second.id]);
    expect((await audit("action=staff_access.changed")).total).toBe(3);
    expect((await audit(`actorId=${collector.id}`)).total).toBe(0);

    const page = await audit("limit=2&offset=2");
    expect(page.total).toBe(3);
    expect(page.rows.map((row) => row.target.id)).toEqual([second.id]);
  });

  describe("filters with counts (ticket 53)", () => {
    /** Writes one record straight into the table, so many actions and targets are cheap. */
    async function insert(
      actorId: string,
      action: string,
      targetType: string,
      targetId: string | null,
    ) {
      await pool.query(
        "INSERT INTO staff_audit (actor_id, action, target_type, target_id) VALUES ($1, $2, $3, $4)",
        [actorId, action, targetType, targetId],
      );
    }

    beforeEach(async () => {
      await insert(owner.id, "user.suspended", "user", collector.id);
      await insert(owner.id, "user.suspension_lifted", "user", collector.id);
      await insert(second.id, "user.suspended", "user", other.id);
      await insert(owner.id, "offer.changed", "offer", null);
      await insert(second.id, "report.closed", "report", UNKNOWN);
    });

    it("answers each filter's values with their counts, and the total of all", async () => {
      const list = await audit();
      expect(list.total).toBe(5);
      expect(list.totalAll).toBe(5);
      expect(list.facets.action).toEqual([
        { value: "offer.changed", count: 1 },
        { value: "report.closed", count: 1 },
        { value: "user.suspended", count: 2 },
        { value: "user.suspension_lifted", count: 1 },
      ]);
      expect(list.facets.targetType).toEqual([
        { value: "offer", count: 1 },
        { value: "report", count: 1 },
        { value: "user", count: 3 },
      ]);
      expect(list.facets.actor).toEqual(
        [
          { value: owner.id, email: owner.email, count: 3 },
          { value: second.id, email: second.email, count: 2 },
        ].sort((a, b) => a.email.localeCompare(b.email)),
      );
    });

    it("ORs the values of one filter and ANDs the filters", async () => {
      const list = await audit("action=user.suspended&action=offer.changed&targetType=user");
      expect(list.total).toBe(2);
      expect(list.rows.map((row) => row.action)).toEqual(["user.suspended", "user.suspended"]);
      expect(list.totalAll).toBe(5);
    });

    it("counts each filter without its own values, under the others", async () => {
      const list = await audit(`action=user.suspended&targetType=offer&actorId=${owner.id}`);
      expect(list.total).toBe(0);
      expect(list.totalAll).toBe(5);
      // Action: by owner on an offer, whatever the action.
      expect(list.facets.action).toEqual([{ value: "offer.changed", count: 1 }]);
      // Target: by owner, suspended, whatever the target.
      expect(list.facets.targetType).toEqual([{ value: "user", count: 1 }]);
      // Actor: suspended on an offer, whoever did it: none.
      expect(list.facets.actor).toEqual([]);
    });

    it("counts under one target and many actors", async () => {
      const list = await audit(`targetId=${collector.id}&actorId=${owner.id}&actorId=${second.id}`);
      expect(list.total).toBe(2);
      expect(list.facets.action).toEqual([
        { value: "user.suspended", count: 1 },
        { value: "user.suspension_lifted", count: 1 },
      ]);
      expect(list.facets.targetType).toEqual([{ value: "user", count: 2 }]);
      expect(list.facets.actor).toEqual([{ value: owner.id, email: owner.email, count: 2 }]);
    });

    it("names an actor whose account is gone by its id alone", async () => {
      const gone = await register("audit-facet-gone@example.com");
      await insert(gone.id, "offer.changed", "offer", null);
      await db.delete(user).where(eq(user.id, gone.id));

      const { facets } = await audit("action=offer.changed");
      // Named Staff first by e-mail, then the ones whose account is gone.
      expect(facets.actor).toEqual([
        { value: owner.id, email: owner.email, count: 1 },
        { value: gone.id, email: null, count: 1 },
      ]);
    });

    it("counts the Staff filter without its own values, and ORs many Staff", async () => {
      const one = await audit(`actorId=${owner.id}`);
      expect(one.total).toBe(3);
      expect(one.facets.actor).toEqual(
        [
          { value: owner.id, email: owner.email, count: 3 },
          { value: second.id, email: second.email, count: 2 },
        ].sort((a, b) => a.email.localeCompare(b.email)),
      );

      const both = await audit(`actorId=${owner.id}&actorId=${second.id}&action=user.suspended`);
      expect(both.total).toBe(2);
    });
  });

  it.each([
    "limit=0",
    "limit=101",
    "offset=-1",
    "actorId=not-an-id",
    "targetId=not-an-id",
    "action=user.renamed",
    "targetType=photo",
    "q=x",
  ])("refuses %s", async (query) => {
    expect((await read(query)).statusCode).toBe(400);
  });

  it("names a deleted actor and target as deleted, and keeps the record", async () => {
    const gone = await register("audit-gone@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, gone.id));
    await setRole(gone, other.id, "admin");
    await db.delete(user).where(eq(user.id, gone.id));
    await setRole(owner, other.id, "user");
    await db.delete(user).where(eq(user.id, other.id));
    other = await register("audit-other-again@example.com");

    const { rows } = await audit();
    expect(rows.map((row) => [row.actor, row.target.label])).toEqual([
      [{ id: owner.id, email: owner.email }, null],
      [{ id: gone.id, email: null }, null],
    ]);
  });

  it("cannot be changed or removed", async () => {
    await setRole(owner, second.id, "admin");
    const [row] = await stored();

    await expect(pool.query("UPDATE staff_audit SET reason = 'edited'")).rejects.toThrow(
      /append-only/,
    );
    await expect(pool.query("DELETE FROM staff_audit")).rejects.toThrow(/append-only/);
    for (const method of ["PATCH", "PUT", "DELETE", "POST"] as const) {
      const response = await app.inject({
        method,
        url: `/v1/admin/audit/${String(row?.id)}`,
        headers: { authorization: `Bearer ${owner.token}` },
        payload: {},
      });
      expect(response.statusCode).toBe(404);
    }
    expect(await stored()).toEqual([row]);
  });

  it("is read by Staff only", async () => {
    expect((await read("", null)).statusCode).toBe(401);
    expect((await read("", collector)).statusCode).toBe(403);
  });
});
