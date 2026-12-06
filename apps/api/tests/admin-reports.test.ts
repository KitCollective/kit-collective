import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminReportRowSchema,
  adminReportTableSchema,
  adminStaffAuditListSchema,
  collectionReportConversationResponseSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { conversation, createDb, moderationReport, resetDatabase, user } from "@kit/db";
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

const UNKNOWN_ID = "550e8400-e29b-41d4-a716-446655440099";

type Account = { id: string; email: string; token: string };

describe("Staff reads and closes reports", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let reporter: Account;
  let reported: Account;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  /** A Collector files a report the way the app does. */
  async function fileReport(
    from: Account,
    about: Account,
    reason?: string,
    conversationId?: string,
  ): Promise<string> {
    const response = await app.inject({
      method: "POST",
      url: conversationId
        ? `/v1/moderation/conversations/${conversationId}/report`
        : `/v1/moderation/peers/${about.id}/report`,
      headers: { authorization: `Bearer ${from.token}` },
      payload: reason === undefined ? {} : { reason },
    });
    expect(response.statusCode, response.body).toBe(201);
    return collectionReportConversationResponseSchema.parse(JSON.parse(response.body)).reportId;
  }

  async function openConversation(a: Account, b: Account): Promise<string> {
    const [lower, upper] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    const [row] = await db
      .insert(conversation)
      .values({ lowerCollectorId: lower, upperCollectorId: upper })
      .returning({ id: conversation.id });
    return row?.id ?? "";
  }

  function list(query = "", as: Account = staff) {
    return app.inject({
      method: "GET",
      url: `/v1/admin/reports${query ? `?${query}` : ""}`,
      headers: { authorization: `Bearer ${as.token}` },
    });
  }

  async function reports(query = "") {
    const response = await list(query);
    expect(response.statusCode, response.body).toBe(200);
    return adminReportTableSchema.parse(JSON.parse(response.body));
  }

  function close(id: string, payload: unknown, as: Account = staff) {
    return app.inject({
      method: "POST",
      url: `/v1/admin/reports/${id}/close`,
      headers: { authorization: `Bearer ${as.token}`, "content-type": "application/json" },
      payload: JSON.stringify(payload),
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

  async function statusOf(id: string) {
    const [row] = await db
      .select({ status: moderationReport.status })
      .from(moderationReport)
      .where(eq(moderationReport.id, id));
    return row?.status;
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

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("reports-staff@example.com");
    reporter = await register("reports-reporter@example.com");
    reported = await register("reports-reported@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
  });

  beforeEach(async () => {
    await pool.query("DELETE FROM moderation_report");
    await pool.query("DELETE FROM conversation");
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe("access", () => {
    it("refuses both routes without a session and for a Collector", async () => {
      const id = await fileReport(reporter, reported, "Spam");
      const anonymousList = await app.inject({ method: "GET", url: "/v1/admin/reports" });
      const anonymousClose = await app.inject({
        method: "POST",
        url: `/v1/admin/reports/${id}/close`,
        payload: { outcome: "dismissed", note: "No" },
      });
      expect(anonymousList.statusCode).toBe(401);
      expect(anonymousClose.statusCode).toBe(401);
      expect((await list("", reporter)).statusCode).toBe(403);
      expect((await close(id, { outcome: "dismissed", note: "No" }, reporter)).statusCode).toBe(
        403,
      );
      expect(await statusOf(id)).toBe("open");
    });
  });

  describe("the queue", () => {
    it.each(["reporter", "reported"] as const)(
      "keeps a report whose %s deleted their account, without an e-mail or handle",
      async (side) => {
        const gone = await register(`reports-gone-${side}@example.com`);
        const id =
          side === "reporter"
            ? await fileReport(gone, reported, "Before I left")
            : await fileReport(reporter, gone, "About someone who left");
        const deleted = await app.inject({
          method: "DELETE",
          url: "/v1/identity/me",
          headers: { authorization: `Bearer ${gone.token}` },
        });
        expect(deleted.statusCode).toBe(204);

        const { rows, total } = await reports();

        expect(total).toBe(1);
        expect(rows[0]?.id).toBe(id);
        expect(rows[0]?.[side]).toEqual({ id: gone.id, email: null, handle: null });
        expect((await close(id, { outcome: "dismissed", note: "Account gone" })).statusCode).toBe(
          200,
        );
      },
    );

    it("shows a report a Collector filed, with who, about whom and why", async () => {
      const id = await fileReport(reporter, reported, "Selling fakes");

      const { rows, total } = await reports();

      expect(total).toBe(1);
      expect(rows[0]).toEqual(
        adminReportRowSchema.parse({
          id,
          createdAt: rows[0]?.createdAt,
          reporter: { id: reporter.id, email: reporter.email, handle: rows[0]?.reporter.handle },
          reported: { id: reported.id, email: reported.email, handle: rows[0]?.reported.handle },
          reason: "Selling fakes",
          conversationId: null,
          userJersey: null,
          status: "open",
          closedBy: null,
          closedAt: null,
          note: null,
        }),
      );
      expect(rows[0]?.reporter.handle).not.toBe("");
    });

    it("says which Conversation a report came from", async () => {
      const conversationId = await openConversation(reporter, reported);
      await fileReport(reporter, reported, undefined, conversationId);

      const [row] = (await reports()).rows;

      expect(row?.conversationId).toBe(conversationId);
      expect(row?.reason).toBeNull();
    });

    it("lists newest first and pages with a true total", async () => {
      const ids: string[] = [];
      for (let i = 0; i < 3; i += 1) {
        ids.push(await fileReport(reporter, reported, `Reason ${i}`));
      }

      const first = await reports("limit=2");
      const second = await reports("limit=2&offset=2");

      expect(first.total).toBe(3);
      expect(first.rows.map((row) => row.id)).toEqual([ids[2], ids[1]]);
      expect(second.rows.map((row) => row.id)).toEqual([ids[0]]);
    });

    it("shows open reports by default and closed ones under their status", async () => {
      const open = await fileReport(reporter, reported, "Open one");
      const actioned = await fileReport(reporter, reported, "Actioned one");
      const dismissed = await fileReport(reporter, reported, "Dismissed one");
      expect((await close(actioned, { outcome: "actioned", note: "Hid it" })).statusCode).toBe(200);
      expect((await close(dismissed, { outcome: "dismissed", note: "Fine" })).statusCode).toBe(200);

      expect((await reports()).rows.map((row) => row.id)).toEqual([open]);
      expect((await reports("status=open")).total).toBe(1);
      expect((await reports("status=actioned")).rows.map((row) => row.id)).toEqual([actioned]);
      expect((await reports("status=dismissed")).rows.map((row) => row.id)).toEqual([dismissed]);
    });

    it("reads a report stored before the queue existed as open", async () => {
      await pool.query(
        "INSERT INTO moderation_report (reporter_id, peer_id, reason) VALUES ($1, $2, 'Old')",
        [reporter.id, reported.id],
      );

      const [row] = (await reports()).rows;

      expect(row?.status).toBe("open");
      expect(row?.reason).toBe("Old");
    });

    it.each([
      "status=closed",
      "limit=0",
      "limit=101",
      "offset=-1",
      "unknown=1",
      "sort=filed",
      "direction=up",
      "reason=rude",
      "from=email",
      "q=a&q=b",
    ])("refuses %s", async (query) => {
      expect((await list(query)).statusCode).toBe(400);
    });
  });

  describe("the queue on the data table", () => {
    /** A report stored directly: filed `daysAgo` days ago, closed `closedAfter` days later. */
    async function stored(
      values: {
        reason?: string | null;
        conversationId?: string | null;
        userJerseyId?: string | null;
        daysAgo?: number;
        status?: "open" | "actioned" | "dismissed";
        closedAfter?: number;
        about?: Account;
      } = {},
    ): Promise<string> {
      const created = new Date(Date.now() - (values.daysAgo ?? 0) * 86_400_000);
      const closed =
        values.closedAfter === undefined
          ? null
          : new Date(created.getTime() + values.closedAfter * 86_400_000);
      const [row] = await db
        .insert(moderationReport)
        .values({
          reporterId: reporter.id,
          peerId: (values.about ?? reported).id,
          reason: values.reason === undefined ? "Rude" : values.reason,
          conversationId: values.conversationId ?? null,
          userJerseyId: values.userJerseyId ?? null,
          createdAt: created,
          status: values.status ?? "open",
          closedAt: closed,
          closedBy: closed ? staff.id : null,
          note: closed ? "Done" : null,
        })
        .returning({ id: moderationReport.id });
      return row?.id ?? "";
    }

    const JERSEY = "550e8400-e29b-41d4-a716-446655440045";

    it("counts each status under the search and filters, and every report in all", async () => {
      await stored({ reason: "Fakes" });
      await stored({ reason: "Rude" });
      await stored({ reason: "Fakes", status: "actioned", closedAfter: 1, daysAgo: 2 });
      await stored({ reason: null, status: "dismissed", closedAfter: 1, daysAgo: 2 });

      const all = await reports();
      expect(all.views).toEqual({ open: 2, actioned: 1, dismissed: 1 });
      expect(all.total).toBe(2);
      expect(all.totalAll).toBe(4);

      const fakes = await reports("q=fakes&status=actioned");
      expect(fakes.views).toEqual({ open: 1, actioned: 1, dismissed: 0 });
      expect(fakes.total).toBe(1);
      expect(fakes.totalAll).toBe(4);

      const none = await reports("reason=none");
      expect(none.views).toEqual({ open: 0, actioned: 0, dismissed: 1 });
      expect(none.totalAll).toBe(4);
      expect((await reports("reason=none&status=dismissed")).total).toBe(1);
    });

    it("searches the reporter's and the reported Collector's handle and the reason", async () => {
      await db.update(user).set({ handle: "rita_reports" }).where(eq(user.id, reporter.id));
      const other = await register("reports-other@example.com");
      await db.update(user).set({ handle: "otto_other" }).where(eq(user.id, other.id));
      await db.update(user).set({ handle: "pia_peer" }).where(eq(user.id, reported.id));
      const aboutPia = await stored({ reason: "Selling fakes", daysAgo: 1 });
      const aboutOtto = await stored({ reason: "Rude in chat", about: other });

      const ids = async (q: string) =>
        (await reports(`q=${encodeURIComponent(q)}`)).rows.map((row) => row.id);

      expect(await ids("RITA")).toEqual([aboutOtto, aboutPia]);
      expect(await ids("pia_")).toEqual([aboutPia]);
      expect(await ids("otto")).toEqual([aboutOtto]);
      expect(await ids("FAKES")).toEqual([aboutPia]);
      expect(await ids("nobody")).toEqual([]);
      // A LIKE wildcard in the search is a character, not a pattern.
      expect(await ids("%")).toEqual([]);
    });

    it("filters by reason and by where it was filed from, counting each without itself", async () => {
      const conversationId = await openConversation(reporter, reported);
      const profileWritten = await stored({ reason: "Rude", daysAgo: 3 });
      const profileBlank = await stored({ reason: null, daysAgo: 2 });
      const jerseyWritten = await stored({ reason: "Fake", userJerseyId: JERSEY, daysAgo: 1 });
      const chatBlank = await stored({ reason: null, conversationId });
      // Another status: not in the open view's rows or counts.
      await stored({ reason: null, userJerseyId: JERSEY, status: "dismissed", closedAfter: 0 });

      const everything = await reports();
      expect(everything.facets).toEqual({
        reason: [
          { value: "written", count: 2 },
          { value: "none", count: 2 },
        ],
        from: [
          { value: "profile", count: 2 },
          { value: "jersey", count: 1 },
          { value: "conversation", count: 1 },
        ],
      });

      const blank = await reports("reason=none");
      expect(blank.rows.map((row) => row.id)).toEqual([chatBlank, profileBlank]);
      expect(blank.total).toBe(2);
      // Reason keeps both values; where from is counted under the reason filter.
      expect(blank.facets.reason).toEqual([
        { value: "written", count: 2 },
        { value: "none", count: 2 },
      ]);
      expect(blank.facets.from).toEqual([
        { value: "profile", count: 1 },
        { value: "conversation", count: 1 },
      ]);

      // Values in one filter are OR; filters are AND.
      const twoPlaces = await reports("from=profile&from=jersey");
      expect(twoPlaces.rows.map((row) => row.id)).toEqual([
        jerseyWritten,
        profileBlank,
        profileWritten,
      ]);
      expect(twoPlaces.facets.reason).toEqual([
        { value: "written", count: 2 },
        { value: "none", count: 1 },
      ]);
      const both = await reports("from=jersey&from=conversation&reason=written");
      expect(both.rows.map((row) => row.id)).toEqual([jerseyWritten]);
      expect((await reports("from=conversation")).rows.map((row) => row.id)).toEqual([chatBlank]);
      expect((await reports("reason=written")).rows.map((row) => row.id)).toEqual([
        jerseyWritten,
        profileWritten,
      ]);
    });

    it("sorts by how long a report has been open, a closed one until it was closed", async () => {
      const week = await stored({ daysAgo: 7 });
      const today = await stored({ daysAgo: 0 });
      const twoDays = await stored({ daysAgo: 2 });
      const shortClosed = await stored({ daysAgo: 30, status: "actioned", closedAfter: 1 });
      const longClosed = await stored({ daysAgo: 10, status: "actioned", closedAfter: 5 });

      const order = async (query: string) => (await reports(query)).rows.map((row) => row.id);

      // Without a sort: newest first.
      expect(await order("")).toEqual([today, twoDays, week]);
      expect(await order("sort=open_for")).toEqual([today, twoDays, week]);
      expect(await order("sort=open_for&direction=desc")).toEqual([week, twoDays, today]);
      expect(await order("status=actioned")).toEqual([longClosed, shortClosed]);
      expect(await order("status=actioned&sort=open_for")).toEqual([shortClosed, longClosed]);
      expect(await order("status=actioned&sort=open_for&direction=desc")).toEqual([
        longClosed,
        shortClosed,
      ]);
    });
  });

  describe("closing", () => {
    it.each(["actioned", "dismissed"] as const)(
      "closes an open report as %s with who, when and the note",
      async (outcome) => {
        const id = await fileReport(reporter, reported, "Rude");

        const response = await close(id, { outcome, note: "  Looked at it  " });

        expect(response.statusCode, response.body).toBe(200);
        const row = adminReportRowSchema.parse(JSON.parse(response.body));
        expect(row.status).toBe(outcome);
        expect(row.closedBy).toEqual({ id: staff.id, email: staff.email });
        expect(row.note).toBe("Looked at it");
        expect(row.closedAt).not.toBeNull();
        const [listed] = (await reports(`status=${outcome}`)).rows;
        expect(listed).toEqual(row);
      },
    );

    it("records the close in the audit log with the note as reason", async () => {
      const id = await fileReport(reporter, reported, "Rude");

      await close(id, { outcome: "actioned", note: "Suspended them" });

      const records = await audit();
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        actor: { id: staff.id, email: staff.email },
        action: "report.closed",
        target: { type: "report", id },
        before: { status: "open" },
        after: { status: "actioned" },
        reason: "Suspended them",
      });
    });

    it.each([
      ["no note", { outcome: "dismissed" }],
      ["an empty note", { outcome: "dismissed", note: "   " }],
      ["a note over 500 characters", { outcome: "dismissed", note: "x".repeat(501) }],
      ["no outcome", { note: "Fine" }],
      ["an outcome that is not a close", { outcome: "open", note: "Fine" }],
      ["an unknown key", { outcome: "dismissed", note: "Fine", extra: 1 }],
    ])("refuses %s and changes nothing", async (_label, payload) => {
      const id = await fileReport(reporter, reported, "Rude");

      const response = await close(id, payload);

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toMatch(/note|outcome|Invalid/i);
      expect(await statusOf(id)).toBe("open");
      expect(await audit()).toEqual([]);
    });

    it("refuses a bad id and an unknown report", async () => {
      expect((await close("not-a-uuid", { outcome: "dismissed", note: "x" })).statusCode).toBe(400);
      expect((await close(UNKNOWN_ID, { outcome: "dismissed", note: "x" })).statusCode).toBe(404);
      expect(await audit()).toEqual([]);
    });

    it("refuses to close a closed report, says so and writes nothing", async () => {
      const id = await fileReport(reporter, reported, "Rude");
      await close(id, { outcome: "dismissed", note: "Fine" });

      const again = await close(id, { outcome: "actioned", note: "Changed my mind" });

      expect(again.statusCode).toBe(409);
      expect(JSON.parse(again.body).message).toBe("This report is already dismissed.");
      expect(await statusOf(id)).toBe("dismissed");
      expect(await audit()).toHaveLength(1);
    });

    it("lets one of two simultaneous closes win", async () => {
      const id = await fileReport(reporter, reported, "Rude");
      const gate = await pool.connect();
      let results: Awaited<ReturnType<typeof close>>[];
      try {
        await gate.query("BEGIN");
        await gate.query("SELECT id FROM moderation_report WHERE id = $1 FOR UPDATE", [id]);
        const running = Promise.all([
          close(id, { outcome: "actioned", note: "First" }),
          close(id, { outcome: "dismissed", note: "Second" }),
        ]);
        await waitForBlockedQueries(pool, 2);
        await gate.query("COMMIT");
        results = await running;
      } finally {
        await gate.query("ROLLBACK");
        gate.release();
      }

      expect(results.map((result) => result.statusCode).sort()).toEqual([200, 409]);
      expect(await audit()).toHaveLength(1);
    });

    it("writes no record when the close itself fails at commit", async () => {
      const id = await fileReport(reporter, reported, "Rude");
      await pool.query(
        "CREATE FUNCTION refuse_close() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$",
      );
      await pool.query(
        "CREATE CONSTRAINT TRIGGER refuse_close AFTER UPDATE ON moderation_report DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION refuse_close()",
      );
      try {
        const response = await close(id, { outcome: "actioned", note: "Hid it" });
        expect(response.statusCode).toBe(500);
      } finally {
        await pool.query("DROP FUNCTION refuse_close() CASCADE");
      }

      expect(await statusOf(id)).toBe("open");
      expect(await audit()).toEqual([]);
    });

    it("leaves the report open when the record cannot be written", async () => {
      const id = await fileReport(reporter, reported, "Rude");

      const response = await refusingRecords(() =>
        close(id, { outcome: "actioned", note: "Hid it" }),
      );

      expect(response.statusCode).toBe(500);
      expect(await statusOf(id)).toBe("open");
      const [row] = (await reports()).rows;
      expect(row?.closedBy).toBeNull();
      expect(row?.note).toBeNull();
    });
  });
});
