import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminConversationDrillSchema,
  adminConversationListSchema,
  adminConversationMessagesSchema,
  adminStaffAuditListSchema,
  collectionReportConversationResponseSchema,
  collectionSaveResponseSchema,
  collectionSendBidResponseSchema,
  collectionSendMessageResponseSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  entitlement,
  league,
  resetDatabase,
  season,
  teamSeason,
  user,
} from "@kit/db";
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

const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAUGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";

/** Words only the messages carry: no Staff answer may contain one. */
const SECRETS = ["Secret-about-the-shirt", "Secret-meet-at-noon", "Secret-reply-from-bo"];

type Account = { id: string; email: string; token: string; handle: string };

/** Staff finds a Conversation without reading it (ticket 32, ADR-0075 proposed). */
describe("Admin Conversations without message text", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let anna: Account;
  let bo: Account;
  let cy: Account;
  let clubId: string;
  let seasonId: string;
  let jerseyId: string;
  let annaBo: string;
  let cyBo: string;
  let bidId: string;
  let newBidId: string;
  let reportId: string;

  const as = (account: Account) => ({ authorization: `Bearer ${account.token}` });

  async function register(handle: string): Promise<Account> {
    const email = `${handle}@example.com`;
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    expect(response.statusCode, response.body).toBe(201);
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    await db.update(user).set({ handle }).where(eq(user.id, session.user.id));
    await db.insert(entitlement).values({
      userId: session.user.id,
      source: "comp",
      expires: new Date(Date.now() + 86_400_000),
    });
    return { id: session.user.id, email, token: session.accessToken, handle };
  }

  type MessagePayload = { text?: string; userJerseyId?: string; contentBase64?: string };

  async function send(from: Account, to: Account, payload: MessagePayload) {
    const response = await app.inject({
      method: "POST",
      url: `/v1/collection/peers/${to.id}/messages`,
      headers: as(from),
      payload,
    });
    expect(response.statusCode, response.body).toBe(201);
    return collectionSendMessageResponseSchema.parse(JSON.parse(response.body));
  }

  function get(url: string, who: Account = staff) {
    return app.inject({ method: "GET", url, headers: as(who) });
  }

  async function list(query = "") {
    const response = await get(`/v1/admin/conversations${query}`);
    expect(response.statusCode, response.body).toBe(200);
    return adminConversationListSchema.parse(JSON.parse(response.body));
  }

  async function auditTotal() {
    const response = await get("/v1/admin/audit");
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).total;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("staff_one");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    anna = await register("anna_kit");
    bo = await register("bo_kit");
    cy = await register("cy_kit");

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
        label: "2023/24",
        startsOn: "2023-07-01",
        endsOn: "2024-06-30",
        calendarKind: "split_year",
      })
      .returning({ id: season.id });
    clubId = cl?.id ?? "";
    seasonId = se?.id ?? "";
    await db.insert(teamSeason).values({ clubId, seasonId });
    await db.insert(catalogLabel).values([
      {
        entityType: "country",
        entityId: dk?.id ?? "",
        locale: "da",
        kind: "label",
        text: "Danmark",
        source: "seed",
      },
      {
        entityType: "league",
        entityId: lg?.id ?? "",
        locale: "da",
        kind: "label",
        text: "Superligaen",
        source: "seed",
      },
      {
        entityType: "club",
        entityId: clubId,
        locale: "da",
        kind: "label",
        text: "F.C. København",
        source: "seed",
      },
    ]);

    // Bo's jersey, open for bids.
    const saved = await app.inject({
      method: "POST",
      url: "/v1/collection/jerseys/save",
      headers: { ...as(bo), "accept-language": "da" },
      payload: {
        clubId,
        seasonId,
        type: "home",
        size: "m",
        condition: 7,
        photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
      },
    });
    expect(saved.statusCode, saved.body).toBe(201);
    jerseyId = collectionSaveResponseSchema.parse(JSON.parse(saved.body)).jersey.id;
    const opened = await app.inject({
      method: "PATCH",
      url: `/v1/collection/jerseys/${jerseyId}/bidding`,
      headers: as(bo),
      payload: { biddingEnabled: true },
    });
    expect(opened.statusCode, opened.body).toBe(200);

    // Anna and Bo: a message about the jersey, a photo, a Bid Bo declines, and Bo's reply.
    annaBo = (await send(anna, bo, { text: SECRETS[0], userJerseyId: jerseyId })).conversationId;
    await send(anna, bo, { contentBase64: JPEG_BASE64 });
    const bid = await app.inject({
      method: "POST",
      url: `/v1/collection/jerseys/${jerseyId}/bids`,
      headers: as(anna),
      payload: { amountDkk: 400 },
    });
    expect(bid.statusCode, bid.body).toBe(201);
    bidId = collectionSendBidResponseSchema.parse(JSON.parse(bid.body)).messageId;
    const declined = await app.inject({
      method: "PATCH",
      url: `/v1/collection/conversations/${annaBo}/messages/${bidId}/bid`,
      headers: as(bo),
      payload: { decision: "decline" },
    });
    expect(declined.statusCode, declined.body).toBe(200);
    // A new Bid after the decline: the latest one, still pending.
    const again = await app.inject({
      method: "POST",
      url: `/v1/collection/jerseys/${jerseyId}/bids`,
      headers: as(anna),
      payload: { amountDkk: 450 },
    });
    expect(again.statusCode, again.body).toBe(201);
    newBidId = collectionSendBidResponseSchema.parse(JSON.parse(again.body)).messageId;
    await send(bo, anna, { text: SECRETS[2] });

    // Cy and Bo, later: one message, reported by Cy.
    cyBo = (await send(cy, bo, { text: SECRETS[1] })).conversationId;
    const report = await app.inject({
      method: "POST",
      url: `/v1/moderation/conversations/${cyBo}/report`,
      headers: as(cy),
      payload: { reason: "Pushy" },
    });
    expect(report.statusCode, report.body).toBe(201);
    reportId = collectionReportConversationResponseSchema.parse(JSON.parse(report.body)).reportId;
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("refuses without a session, for a Collector, a bad id and an unknown Conversation", async () => {
    const anonymous = await app.inject({ method: "GET", url: "/v1/admin/conversations" });
    expect(anonymous.statusCode).toBe(401);
    expect((await get("/v1/admin/conversations", anna)).statusCode).toBe(403);
    expect((await get(`/v1/admin/conversations/${annaBo}`, anna)).statusCode).toBe(403);
    expect((await get("/v1/admin/conversations/not-a-uuid")).statusCode).toBe(400);
    expect((await get("/v1/admin/conversations?reported=maybe")).statusCode).toBe(400);
    expect((await get("/v1/admin/conversations?sort=bids")).statusCode).toBe(400);
    expect((await get("/v1/admin/conversations?direction=up")).statusCode).toBe(400);
    expect(
      (await get("/v1/admin/conversations/00000000-0000-4000-8000-000000000032")).statusCode,
    ).toBe(404);
  });

  it("lists newest activity first, with the Collectors, the jersey, the latest Bid and counts", async () => {
    const { rows, total } = await list();
    expect(total).toBe(2);
    expect(rows.map((row) => row.id)).toEqual([cyBo, annaBo]);

    const [cyRow, annaRow] = rows;
    expect(cyRow?.collectors.map((c) => c.handle).sort()).toEqual(["bo_kit", "cy_kit"]);
    expect(cyRow).toMatchObject({
      userJersey: null,
      latestBid: null,
      messageCount: 1,
      reported: true,
    });

    expect(annaRow?.collectors.map((c) => c.handle).sort()).toEqual(["anna_kit", "bo_kit"]);
    expect(annaRow).toMatchObject({
      userJersey: {
        id: jerseyId,
        ownerId: bo.id,
        clubLabel: "F.C. København",
        seasonLabel: "2023/24",
        type: "home",
      },
      latestBid: { id: newBidId, senderId: anna.id, amountDkk: 450, status: "pending" },
      messageCount: 5,
      reported: false,
    });
  });

  it("pages, searches either Collector's handle, and filters by reported", async () => {
    const first = await list("?limit=1");
    expect(first.total).toBe(2);
    expect(first.rows.map((row) => row.id)).toEqual([cyBo]);
    expect((await list("?limit=1&offset=1")).rows.map((row) => row.id)).toEqual([annaBo]);

    expect((await list("?q=ANNA")).rows.map((row) => row.id)).toEqual([annaBo]);
    expect((await list("?q=bo_")).rows.map((row) => row.id)).toEqual([cyBo, annaBo]);
    expect((await list("?q=nobody")).total).toBe(0);
    // A LIKE wildcard in the search is a character, not a pattern.
    expect((await list("?q=%25")).total).toBe(0);

    expect((await list("?reported=true")).rows.map((row) => row.id)).toEqual([cyBo]);
    expect((await list("?reported=false")).rows.map((row) => row.id)).toEqual([annaBo]);
  });

  it("counts each view under the search, and every Conversation in all", async () => {
    const all = await list();
    expect(all.views).toEqual({ all: 2, reported: 1, unreported: 1 });
    expect(all.totalAll).toBe(2);

    const anna = await list("?q=anna&reported=false");
    expect(anna.views).toEqual({ all: 1, reported: 0, unreported: 1 });
    expect(anna.total).toBe(1);
    expect(anna.totalAll).toBe(2);
    expect((await list("?reported=true")).total).toBe(1);
    expect((await list("?reported=false")).total).toBe(1);
  });

  it("sorts by last activity and by message count", async () => {
    const order = async (query: string) => (await list(query)).rows.map((row) => row.id);
    expect(await order("?sort=activity")).toEqual([annaBo, cyBo]);
    expect(await order("?sort=activity&direction=desc")).toEqual([cyBo, annaBo]);
    expect(await order("?sort=messages")).toEqual([cyBo, annaBo]);
    expect(await order("?sort=messages&direction=desc")).toEqual([annaBo, cyBo]);
    // Sorted, still paged.
    expect(await order("?sort=messages&limit=1&offset=1")).toEqual([annaBo]);
  });

  it("names the jersey's first photo, for the row's photo", async () => {
    const [, annaRow] = (await list()).rows;
    expect(annaRow?.userJersey?.photoPath).toMatch(
      new RegExp(
        `^/admin/collectors/${bo.id}/jerseys/${jerseyId}/photos/[0-9a-f-]+\\?variant=grid$`,
      ),
    );
    expect(annaRow?.latestBid?.userJersey.photoPath).toBe(annaRow?.userJersey?.photoPath);
    const photo = await get(`/v1${annaRow?.userJersey?.photoPath ?? ""}`);
    expect(photo.statusCode).toBe(200);
  });

  it("reads one Conversation with every Bid and its reports", async () => {
    const answer = await get(`/v1/admin/conversations/${annaBo}`);
    expect(answer.statusCode, answer.body).toBe(200);
    const drill = adminConversationDrillSchema.parse(JSON.parse(answer.body));
    expect(drill.collectors.map((c) => c.id).sort()).toEqual([anna.id, bo.id].sort());
    expect(drill.messageCount).toBe(5);
    const jersey = {
      id: jerseyId,
      ownerId: bo.id,
      clubLabel: "F.C. København",
      seasonLabel: "2023/24",
      type: "home",
      photoPath: expect.stringMatching(`^/admin/collectors/${bo.id}/jerseys/${jerseyId}/photos/`),
    };
    expect(drill.bids).toEqual([
      {
        id: newBidId,
        senderId: anna.id,
        amountDkk: 450,
        status: "pending",
        createdAt: expect.any(String),
        userJersey: jersey,
      },
      {
        id: bidId,
        senderId: anna.id,
        amountDkk: 400,
        status: "declined",
        createdAt: expect.any(String),
        userJersey: jersey,
      },
    ]);
    expect(drill.reports).toEqual([]);

    const reported = adminConversationDrillSchema.parse(
      JSON.parse((await get(`/v1/admin/conversations/${cyBo}`)).body),
    );
    expect(reported.reports).toEqual([
      { id: reportId, createdAt: expect.any(String), status: "open", reporterHandle: "cy_kit" },
    ]);
  });

  it("never answers with message text or a photo's key", async () => {
    const answers = [
      await get("/v1/admin/conversations"),
      await get("/v1/admin/conversations?reported=true"),
      await get("/v1/admin/conversations?q=bo"),
      await get(`/v1/admin/conversations/${annaBo}`),
      await get(`/v1/admin/conversations/${cyBo}`),
    ];
    for (const answer of answers) {
      expect(answer.statusCode, answer.body).toBe(200);
      for (const secret of SECRETS) {
        expect(answer.body).not.toContain(secret);
      }
      expect(answer.body).not.toContain("conversation/");
    }
  });

  it("writes no audit record for reading", async () => {
    const before = await auditTotal();
    await get("/v1/admin/conversations");
    await get(`/v1/admin/conversations/${annaBo}`);
    await get(`/v1/admin/conversations/${cyBo}`);
    expect(await auditTotal()).toBe(before);
  });

  describe("opening a reported Conversation's messages (ticket 33, ADR-0075)", () => {
    function openMessages(id: string, payload: unknown, who: Account = staff) {
      return app.inject({
        method: "POST",
        url: `/v1/admin/conversations/${id}/messages`,
        headers: { ...as(who), "content-type": "application/json" },
        payload: JSON.stringify(payload),
      });
    }

    async function records() {
      const response = await get("/v1/admin/audit?action=conversation.read");
      return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
    }

    it("refuses without a session, for a Collector, and for an unknown Conversation", async () => {
      const anonymous = await app.inject({
        method: "POST",
        url: `/v1/admin/conversations/${cyBo}/messages`,
        payload: { reason: "Checking the report" },
      });
      expect(anonymous.statusCode).toBe(401);
      expect((await openMessages(cyBo, { reason: "x" }, cy)).statusCode).toBe(403);
      expect((await openMessages("not-a-uuid", { reason: "x" })).statusCode).toBe(400);
      const unknown = await openMessages("00000000-0000-4000-8000-000000000033", {
        reason: "Checking",
      });
      expect(unknown.statusCode).toBe(404);
      expect(await records()).toEqual([]);
    });

    it("refuses a missing or empty reason, and writes nothing", async () => {
      for (const payload of [{}, { reason: "" }, { reason: "   " }, { reason: "x".repeat(501) }]) {
        const response = await openMessages(cyBo, payload);
        expect(response.statusCode, JSON.stringify(payload)).toBe(400);
        for (const secret of SECRETS) {
          expect(response.body).not.toContain(secret);
        }
      }
      expect(await records()).toEqual([]);
    });

    it("refuses a Conversation no report names, with a sentence, and writes nothing", async () => {
      const response = await openMessages(annaBo, { reason: "Curious" });
      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body).message).toMatch(/report/i);
      for (const secret of SECRETS) {
        expect(response.body).not.toContain(secret);
      }
      expect(await records()).toEqual([]);
    });

    it("answers a reported Conversation's messages and records the read first", async () => {
      const response = await openMessages(cyBo, { reason: "Checking the report" });
      expect(response.statusCode, response.body).toBe(200);
      const answer = adminConversationMessagesSchema.parse(JSON.parse(response.body));
      expect(answer.reportId).toBe(reportId);
      expect(answer.messages).toEqual([
        {
          id: expect.any(String),
          senderId: cy.id,
          kind: "text",
          text: SECRETS[1],
          hasPhoto: false,
          bidAmountDkk: null,
          bidStatus: null,
          createdAt: expect.any(String),
        },
      ]);

      const [record] = await records();
      expect(record).toMatchObject({
        actor: { id: staff.id },
        action: "conversation.read",
        target: { type: "conversation", id: cyBo },
        reason: "Checking the report",
        after: { reportId, messageCount: 1 },
      });
      // The record says that Staff read, never what.
      expect(JSON.stringify(record)).not.toContain(SECRETS[1]);
    });

    it("writes a record for every read", async () => {
      const before = (await records()).length;
      await openMessages(cyBo, { reason: "Second look" });
      await openMessages(cyBo, { reason: "Third look" });
      const after = await records();
      expect(after).toHaveLength(before + 2);
      expect(after.slice(0, 2).map((row) => row.reason)).toEqual(["Third look", "Second look"]);
    });

    it("answers no messages when the record cannot be written", async () => {
      await pool.query(`
        CREATE FUNCTION refuse_audit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'audit is down'; END $$;
        CREATE TRIGGER refuse_audit BEFORE INSERT ON staff_audit
        FOR EACH ROW EXECUTE FUNCTION refuse_audit();
      `);
      try {
        const response = await openMessages(cyBo, { reason: "While the log is down" });
        expect(response.statusCode).toBe(500);
        expect(response.body).not.toContain(SECRETS[1]);
      } finally {
        await pool.query("DROP TRIGGER refuse_audit ON staff_audit; DROP FUNCTION refuse_audit();");
      }
    });

    it("answers every kind in order: a photo only as there, a Bid with its amount", async () => {
      const report = await app.inject({
        method: "POST",
        url: `/v1/moderation/conversations/${annaBo}/report`,
        headers: as(bo),
        payload: { reason: "Lowball" },
      });
      expect(report.statusCode, report.body).toBe(201);

      // A second, newer report: the read rests on the newest one.
      const newer = await app.inject({
        method: "POST",
        url: `/v1/moderation/conversations/${annaBo}/report`,
        headers: as(anna),
        payload: { reason: "Rude" },
      });
      expect(newer.statusCode, newer.body).toBe(201);
      const newerId = collectionReportConversationResponseSchema.parse(
        JSON.parse(newer.body),
      ).reportId;

      const response = await openMessages(annaBo, { reason: "Checking the bids" });
      expect(response.statusCode, response.body).toBe(200);
      const { messages, reportId: restsOn } = adminConversationMessagesSchema.parse(
        JSON.parse(response.body),
      );
      expect(restsOn).toBe(newerId);
      expect(messages.map((message) => [message.kind, message.text, message.hasPhoto])).toEqual([
        ["text", SECRETS[0], false],
        ["image", null, true],
        ["bid", null, false],
        ["bid", null, false],
        ["text", SECRETS[2], false],
      ]);
      expect(messages.map((message) => message.bidAmountDkk)).toEqual([null, null, 400, 450, null]);
      expect(messages[2]?.bidStatus).toBe("declined");
      expect(response.body).not.toContain("conversation/");
    });
  });
});
