import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  collectionConversationDetailSchema,
  collectionConversationsSchema,
  collectionSaveResponseSchema,
  collectionSendBidResponseSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  league,
  resetDatabase,
  season,
  teamSeason,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import type { OutboundMail } from "../dist/notify/mailer.adapter.js";
import { MAILER } from "../dist/notify/mailer.token.js";
import { PUSH_SENDER } from "../dist/notify/push/push-sender.adapter.js";
import { RecordingPushSender } from "../dist/notify/push/recording-push.adapter.js";
import { clearAuthThrottleHits } from "./helpers/auth-throttle.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAUGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";

type Collector = { token: string; email: string; device: string };

const mails: OutboundMail[] = [];
const pushes = new RecordingPushSender();

describe("A Bid note travels with its Bid /v1", () => {
  let app: NestFastifyApplication;
  let fixture: { clubId: string; seasonId: string };
  let counter = 0;
  const env = { ...process.env };

  async function insertCatalog() {
    const { db, pool } = createDb(DATABASE_URL);
    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    const countryId = dk?.id ?? "";
    const [top] = await db.insert(league).values({ countryId }).returning({ id: league.id });
    const [fck] = await db
      .insert(club)
      .values({ countryId, kind: "club" })
      .returning({ id: club.id });
    const [year] = await db
      .insert(season)
      .values({
        leagueId: top?.id ?? "",
        label: "2023/24",
        startsOn: "2023-07-01",
        endsOn: "2024-06-30",
        calendarKind: "split_year",
      })
      .returning({ id: season.id });
    const ids = { clubId: fck?.id ?? "", seasonId: year?.id ?? "" };
    await db.insert(teamSeason).values(ids);
    const label = { locale: "da", kind: "label", source: "seed" } as const;
    await db.insert(catalogLabel).values([
      { ...label, entityType: "country", entityId: countryId, text: "Danmark" },
      { ...label, entityType: "league", entityId: top?.id ?? "", text: "Superligaen" },
      { ...label, entityType: "club", entityId: ids.clubId, text: "F.C. København" },
    ]);
    await pool.end();
    return ids;
  }

  const call = (
    who: Collector,
    method: "GET" | "POST" | "PATCH" | "PUT",
    url: string,
    payload?: Record<string, string | number | boolean | object[]>,
  ) =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${who.token}`, "accept-language": "da" },
      payload,
    });

  /** A Collector with push on and one phone. */
  async function collector(): Promise<Collector> {
    counter += 1;
    const email = `note-${counter}@example.com`;
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(response.json());
    const who = {
      token: session.accessToken,
      email,
      device: `ExponentPushToken[note-${counter}]`,
    };
    await call(who, "PATCH", "/v1/identity/prefs", { pushEnabled: true });
    await call(who, "PUT", "/v1/notify/push-devices", { token: who.device, platform: "ios" });
    return who;
  }

  /** One owner with a jersey open for Bid, and one other Collector. */
  async function openJersey() {
    const owner = await collector();
    const saved = await call(owner, "POST", "/v1/collection/jerseys/save", {
      ...fixture,
      type: "home",
      size: "m",
      condition: 7,
      photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
    });
    const jerseyId = collectionSaveResponseSchema.parse(saved.json()).jersey.id;
    await call(owner, "PATCH", `/v1/collection/jerseys/${jerseyId}/bidding`, {
      biddingEnabled: true,
    });
    const bidder = await collector();
    mails.length = 0;
    pushes.sent.length = 0;
    return { owner, bidder, jerseyId };
  }

  const sendBid = (bidder: Collector, jerseyId: string, bidNote?: string) =>
    call(bidder, "POST", `/v1/collection/jerseys/${jerseyId}/bids`, {
      amountDkk: 350,
      ...(bidNote === undefined ? {} : { bidNote }),
    });

  async function sentBid(bidder: Collector, jerseyId: string, bidNote?: string) {
    const response = await sendBid(bidder, jerseyId, bidNote);
    expect(response.statusCode).toBe(201);
    return collectionSendBidResponseSchema.parse(response.json());
  }

  async function thread(who: Collector, conversationId: string) {
    const response = await call(who, "GET", `/v1/collection/conversations/${conversationId}`);
    expect(response.statusCode).toBe(200);
    return collectionConversationDetailSchema.parse(response.json()).messages;
  }

  async function inbox(who: Collector) {
    const response = await call(who, "GET", "/v1/collection/conversations");
    return collectionConversationsSchema.parse(response.json());
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_URL = "https://api.test";
    process.env.APP_LINK_BASE_URL = "https://app.test";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    fixture = await insertCatalog();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue({
        async send(mail: OutboundMail) {
          mails.push(mail);
        },
      })
      .overrideProvider(PUSH_SENDER)
      .useValue(pushes)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  }, 60_000);

  afterAll(async () => {
    process.env = { ...env };
    await app.close();
  });

  beforeEach(async () => {
    await clearAuthThrottleHits();
  });

  it("stores the note on the bid and shows it to the owner there", async () => {
    const { owner, bidder, jerseyId } = await openJersey();

    const sent = await sentBid(bidder, jerseyId, "Kan hente i Aarhus");

    expect(await thread(owner, sent.conversationId)).toEqual([
      expect.objectContaining({
        id: sent.messageId,
        kind: "bid",
        bidAmountDkk: 350,
        text: "Kan hente i Aarhus",
      }),
    ]);
  });

  it("adds no message of its own, notifies once and leaves the bid as the latest event", async () => {
    const { owner, bidder, jerseyId } = await openJersey();

    const sent = await sentBid(bidder, jerseyId, "Kan hente i Aarhus");

    expect(pushes.sent.filter((push) => push.to === owner.device)).toHaveLength(1);
    const toOwner = mails.filter((mail) => mail.to === owner.email);
    expect(toOwner).toHaveLength(1);
    // Push and mail speak about the bid and do not quote the note.
    expect(JSON.stringify([pushes.sent, toOwner])).not.toContain("Kan hente i Aarhus");

    const list = await inbox(owner);
    expect(list.unreadCount).toBe(1);
    expect(list.conversations[0]?.latest).toEqual({
      kind: "bid",
      amountDkk: 350,
      status: "pending",
      role: "incoming",
    });
    expect(JSON.stringify(list)).not.toContain("Kan hente i Aarhus");
    expect(await thread(owner, sent.conversationId)).toHaveLength(1);
  });

  it("sends a bid without a note as before", async () => {
    const { owner, bidder, jerseyId } = await openJersey();

    const sent = await sentBid(bidder, jerseyId);

    const [bid] = await thread(owner, sent.conversationId);
    expect(bid).toMatchObject({ kind: "bid", bidAmountDkk: 350 });
    expect(bid?.text).toBeUndefined();
  });

  it.each(["", "   ", " \n\t ", " ".repeat(300)])(
    "stores an empty note (%j) as no note",
    async (blank) => {
      const { owner, bidder, jerseyId } = await openJersey();

      const sent = await sentBid(bidder, jerseyId, blank);

      const [bid] = await thread(owner, sent.conversationId);
      expect(bid).toMatchObject({ kind: "bid", bidAmountDkk: 350 });
      expect(bid?.text).toBeUndefined();
    },
  );

  it("accepts a note of 280 characters and refuses one of 281", async () => {
    const { owner, bidder, jerseyId } = await openJersey();

    const refused = await sendBid(bidder, jerseyId, "a".repeat(281));
    expect(refused.statusCode).toBe(400);
    expect((await inbox(owner)).conversations).toEqual([]);

    const sent = await sentBid(bidder, jerseyId, "a".repeat(280));
    const [bid] = await thread(owner, sent.conversationId);
    expect(bid?.text).toBe("a".repeat(280));
  });

  it("refuses a bid with a note across a block, and on a private jersey", async () => {
    const blocked = await openJersey();
    const first = await sentBid(blocked.bidder, blocked.jerseyId);
    await call(blocked.owner, "POST", `/v1/moderation/conversations/${first.conversationId}/block`);
    expect((await sendBid(blocked.bidder, blocked.jerseyId, "Hej")).statusCode).toBe(403);

    const hidden = await openJersey();
    await call(hidden.owner, "PATCH", `/v1/collection/jerseys/${hidden.jerseyId}/private`, {
      private: true,
    });
    expect((await sendBid(hidden.bidder, hidden.jerseyId, "Hej")).statusCode).toBe(400);
    expect((await inbox(hidden.owner)).conversations).toEqual([]);
  });

  it("cannot be quoted by a reply apart from its bid", async () => {
    const { owner, bidder, jerseyId } = await openJersey();
    const sent = await sentBid(bidder, jerseyId, "Kan hente i Aarhus");

    const reply = await call(
      owner,
      "POST",
      `/v1/collection/conversations/${sent.conversationId}/messages`,
      { text: "Hvornår?", replyToMessageId: sent.messageId },
    );
    expect(reply.statusCode).toBe(201);

    const [, answer] = await thread(owner, sent.conversationId);
    expect(answer?.replyTo).toBeUndefined();
  });
});
