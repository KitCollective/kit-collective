import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminStaffAuditListSchema,
  identityRoleErrorSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, resetDatabase, user, wishlistEntry } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import type { MailerAdapter, OutboundMail } from "../dist/notify/mailer.adapter.js";
import { MAILER } from "../dist/notify/mailer.token.js";
import { waitForBlockedQueries } from "./helpers/blocked-queries.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const UNKNOWN_ID = "550e8400-e29b-41d4-a716-446655440099";

type Account = { id: string; email: string; token: string };

class TestMailer implements MailerAdapter {
  sent: OutboundMail[] = [];
  async send(mail: OutboundMail): Promise<void> {
    this.sent.push(mail);
  }
}

describe("Staff deletes a Collector through the self-delete", () => {
  const mailer = new TestMailer();
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let counter = 0;

  async function register(label: string): Promise<Account> {
    counter += 1;
    const email = `staff-delete-${label}-${counter}@example.com`;
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  async function makeStaff(account: Account) {
    await db.update(user).set({ role: "admin" }).where(eq(user.id, account.id));
  }

  function staffDelete(target: string, payload: unknown, as: Account = staff) {
    return app.inject({
      method: "DELETE",
      url: `/v1/admin/collectors/${target}`,
      headers: { authorization: `Bearer ${as.token}`, "content-type": "application/json" },
      payload: JSON.stringify(payload),
    });
  }

  /** The refusal's code and sentence; the body also carries the HTTP status. */
  const roleError = (body: string) => {
    const { code, message } = JSON.parse(body);
    return identityRoleErrorSchema.parse({ code, message });
  };

  const selfDelete = (as: Account) =>
    app.inject({
      method: "DELETE",
      url: "/v1/identity/me",
      headers: { authorization: `Bearer ${as.token}` },
    });

  async function exists(id: string): Promise<boolean> {
    const { rows } = await pool.query('SELECT 1 FROM "user" WHERE id = $1', [id]);
    return rows.length === 1;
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

  /** What an account leaves behind, by table, so two deletes can be compared. */
  async function leftBehind(id: string) {
    const counts: Record<string, number> = {};
    const where: [table: string, column: string][] = [
      ['"user"', "id"],
      ["session", "user_id"],
      ["user_jersey", "user_id"],
      ["wishlist_entry", "user_id"],
      ["moderation_block", "blocker_id"],
      ["moderation_report", "reporter_id"],
    ];
    for (const [table, column] of where) {
      const { rows } = await pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE ${column} = $1`,
        [id],
      );
      counts[table] = rows[0]?.n ?? 0;
    }
    return counts;
  }

  /** A Collector who has done a bit of everything the delete must clean up. */
  async function busyCollector(label: string): Promise<Account> {
    const collector = await register(label);
    const other = await register(`${label}-other`);
    await db.insert(wishlistEntry).values({ userId: collector.id });
    for (const action of ["report", "block"]) {
      const response = await app.inject({
        method: "POST",
        url: `/v1/moderation/peers/${other.id}/${action}`,
        headers: { authorization: `Bearer ${collector.token}` },
        payload: action === "report" ? { reason: "Spam" } : undefined,
      });
      expect(response.statusCode).toBe(201);
    }
    return collector;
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
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue(mailer)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    staff = await register("staff");
    await makeStaff(staff);
  });

  beforeEach(async () => {
    mailer.sent = [];
    await clearAudit();
    // Only the one Staff account from beforeAll stays Staff between tests.
    await db.update(user).set({ role: "user" }).where(eq(user.role, "admin"));
    await makeStaff(staff);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe("access and input", () => {
    it("refuses without a session, for a Collector, a bad id, no reason and an unknown User", async () => {
      const target = await register("target");
      const anonymous = await app.inject({
        method: "DELETE",
        url: `/v1/admin/collectors/${target.id}`,
        payload: { reason: "Asked" },
      });
      expect(anonymous.statusCode).toBe(401);
      expect((await staffDelete(target.id, { reason: "Asked" }, target)).statusCode).toBe(403);
      expect((await staffDelete("not-a-uuid", { reason: "Asked" })).statusCode).toBe(400);
      for (const body of [
        {},
        { reason: "   " },
        { reason: "x".repeat(501) },
        { reason: "a", x: 1 },
      ]) {
        expect((await staffDelete(target.id, body)).statusCode).toBe(400);
      }
      expect((await staffDelete(UNKNOWN_ID, { reason: "Asked" })).statusCode).toBe(404);
      expect(await exists(target.id)).toBe(true);
      expect(await audit()).toEqual([]);
    });
  });

  describe("the delete", () => {
    it("leaves behind what a self-delete leaves behind, and sends the same mail", async () => {
      const bySelf = await busyCollector("self");
      const byStaff = await busyCollector("staff-target");

      mailer.sent = [];
      expect((await selfDelete(bySelf)).statusCode).toBe(204);
      const selfMails = mailer.sent.map((mail) => [mail.to === bySelf.email, mail.subject]);
      mailer.sent = [];
      expect((await staffDelete(byStaff.id, { reason: "Asked by mail" })).statusCode).toBe(204);
      const staffMails = mailer.sent.map((mail) => [mail.to === byStaff.email, mail.subject]);

      expect(await leftBehind(byStaff.id)).toEqual(await leftBehind(bySelf.id));
      expect(await leftBehind(byStaff.id)).toMatchObject({
        '"user"': 0,
        session: 0,
        wishlist_entry: 0,
      });
      expect(staffMails).toEqual(selfMails);
      expect(staffMails).toHaveLength(1);
    });

    it("ends the Collector's sessions and sign-in", async () => {
      const target = await register("signed-in");

      await staffDelete(target.id, { reason: "Asked" });

      const me = await app.inject({
        method: "GET",
        url: "/v1/identity/me",
        headers: { authorization: `Bearer ${target.token}` },
      });
      expect(me.statusCode).toBe(401);
      const login = await app.inject({
        method: "POST",
        url: "/v1/identity/login",
        payload: { email: target.email, password: "password123" },
      });
      expect(login.statusCode).toBe(401);
    });

    it("records who deleted whom and why, and the record outlives the account", async () => {
      const target = await register("audited");

      await staffDelete(target.id, { reason: "  Asked by mail  " });

      const records = await audit();
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        actor: { id: staff.id, email: staff.email },
        action: "user.deleted",
        target: { type: "user", id: target.id, label: null },
        before: { role: "user" },
        after: null,
        reason: "Asked by mail",
      });
      expect(JSON.stringify(records[0])).not.toContain(target.email);
    });

    it("deletes another Staff account while one Staff account remains", async () => {
      const other = await register("other-staff");
      await makeStaff(other);

      expect((await staffDelete(other.id, { reason: "Left the team" })).statusCode).toBe(204);
      expect((await audit())[0]?.before).toEqual({ role: "admin" });
    });

    it("keeps the account and writes nothing when the record cannot be written", async () => {
      const target = await register("refused-record");
      mailer.sent = [];
      await pool.query(
        "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
      );
      try {
        expect((await staffDelete(target.id, { reason: "Asked" })).statusCode).toBe(500);
      } finally {
        await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
      }
      expect(await exists(target.id)).toBe(true);
      expect(mailer.sent).toEqual([]);
    });

    it("writes no record when the account delete fails at commit", async () => {
      const target = await register("refused-delete");
      await pool.query(
        "CREATE FUNCTION refuse_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$",
      );
      await pool.query(
        'CREATE CONSTRAINT TRIGGER refuse_delete AFTER DELETE ON "user" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION refuse_delete()',
      );
      try {
        expect((await staffDelete(target.id, { reason: "Asked" })).statusCode).toBe(500);
      } finally {
        await pool.query("DROP FUNCTION refuse_delete() CASCADE");
      }
      expect(await exists(target.id)).toBe(true);
      expect(await audit()).toEqual([]);
    });
  });

  describe("Staff access guards", () => {
    it("refuses deleting yourself through the Staff route", async () => {
      const other = await register("second-staff");
      await makeStaff(other);

      const response = await staffDelete(staff.id, { reason: "Me" });

      expect(response.statusCode).toBe(409);
      expect(roleError(response.body).code).toBe("SELF_DELETE");
      expect(await exists(staff.id)).toBe(true);
      expect(await audit()).toEqual([]);
    });

    it("refuses the last Staff account deleting itself in the app", async () => {
      mailer.sent = [];
      const response = await selfDelete(staff);

      expect(response.statusCode).toBe(409);
      expect(roleError(response.body).code).toBe("LAST_ADMIN_DELETE");
      expect(await exists(staff.id)).toBe(true);
      expect(mailer.sent).toEqual([]);
    });

    it("counts a suspended Staff account as none that remains", async () => {
      const suspendedStaff = await register("suspended-staff");
      await makeStaff(suspendedStaff);
      await db
        .update(user)
        .set({ suspendedAt: new Date(), suspendedBy: staff.id, suspendedReason: "Test" })
        .where(eq(user.id, suspendedStaff.id));
      try {
        const response = await selfDelete(staff);

        expect(response.statusCode).toBe(409);
        expect(roleError(response.body).code).toBe("LAST_ADMIN_DELETE");
        expect(await exists(staff.id)).toBe(true);

        // The suspended one can still be deleted: the active Staff account remains.
        expect((await staffDelete(suspendedStaff.id, { reason: "Left" })).statusCode).toBe(204);
        expect(await exists(suspendedStaff.id)).toBe(false);
      } finally {
        await db
          .update(user)
          .set({ suspendedAt: null, suspendedBy: null, suspendedReason: null })
          .where(eq(user.id, suspendedStaff.id));
      }
    });

    it("lets a Staff account delete itself in the app while another remains", async () => {
      const leaving = await register("leaving-staff");
      await makeStaff(leaving);

      expect((await selfDelete(leaving)).statusCode).toBe(204);
      expect(await exists(leaving.id)).toBe(false);
    });

    it("lets only one of two Staff accounts delete the other at the same time", async () => {
      const other = await register("racing-staff");
      await makeStaff(other);
      const gate = await pool.connect();
      let results: Awaited<ReturnType<typeof staffDelete>>[];
      try {
        await gate.query("BEGIN");
        await gate.query(`SELECT id FROM "user" WHERE role = 'admin' FOR UPDATE`);
        const running = Promise.all([
          staffDelete(other.id, { reason: "One" }, staff),
          staffDelete(staff.id, { reason: "Two" }, other),
        ]);
        await waitForBlockedQueries(pool, 2);
        await gate.query("COMMIT");
        results = await running;
      } finally {
        await gate.query("ROLLBACK");
        gate.release();
      }

      const codes = results.map((result) => result.statusCode).sort();
      expect(codes).toEqual([204, 409]);
      const { rows } = await pool.query(
        `SELECT count(*)::int AS n FROM "user" WHERE role = 'admin'`,
      );
      expect(rows[0]?.n).toBe(1);
    });
  });
});
