import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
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
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { saveNotificationPrefs } from "../dist/notify/notification-prefs.js";
import { PushGate } from "../dist/notify/push/push-gate.service.js";
import { PUSH_RULES } from "../dist/notify/push/push-rules.js";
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

type Collector = { id: string; handle: string; token: string; device: string };

describe("The push gate /v1", () => {
  let app: NestFastifyApplication;
  const sender = new RecordingPushSender();
  // Only the wish case wishes for and saves the wished club. A wish is matched after the opening has
  // answered, so a wish any other case's jersey met would push at a time no case controls.
  const fixture = { clubId: "", wishedClubId: "", seasonId: "" };
  let counter = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-not-for-production";
    process.env.BETTER_AUTH_URL = "https://api.test";
    process.env.APP_LINK_BASE_URL = "https://app.test";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    await insertCatalog();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PUSH_SENDER)
      .useValue(sender)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await clearAuthThrottleHits();
    sender.sent.length = 0;
  });

  async function insertCatalog() {
    const { db, pool } = createDb(DATABASE_URL);
    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    const countryId = dk?.id ?? "";
    const [top] = await db.insert(league).values({ countryId }).returning({ id: league.id });
    const [fck] = await db
      .insert(club)
      .values({ countryId, kind: "club" })
      .returning({ id: club.id });
    const [bif] = await db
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
    fixture.clubId = fck?.id ?? "";
    fixture.wishedClubId = bif?.id ?? "";
    fixture.seasonId = year?.id ?? "";
    await db.insert(teamSeason).values(
      [fixture.clubId, fixture.wishedClubId].map((clubId) => ({
        clubId,
        seasonId: fixture.seasonId,
      })),
    );
    const label = { locale: "da", kind: "label", source: "seed" } as const;
    await db.insert(catalogLabel).values([
      { ...label, entityType: "country", entityId: countryId, text: "Danmark" },
      { ...label, entityType: "league", entityId: top?.id ?? "", text: "Superligaen" },
      { ...label, entityType: "club", entityId: fixture.clubId, text: "F.C. København" },
      { ...label, entityType: "club", entityId: fixture.wishedClubId, text: "Brøndby IF" },
    ]);
    await pool.end();
  }

  const call = (
    who: Collector,
    method: "POST" | "PATCH" | "PUT",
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
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: `gate-${counter}@test.kitcollective`, password: "password123" },
    });
    const session = identitySessionSchema.parse(response.json());
    const who = {
      id: session.user.id,
      handle: session.user.handle,
      token: session.accessToken,
      device: `ExponentPushToken[gate-${counter}]`,
    };
    await call(who, "PATCH", "/v1/identity/prefs", { pushEnabled: true });
    await call(who, "PUT", "/v1/notify/push-devices", { token: who.device, platform: "ios" });
    return who;
  }

  async function jersey(owner: Collector, clubId = fixture.clubId): Promise<string> {
    const response = await call(owner, "POST", "/v1/collection/jerseys/save", {
      clubId,
      seasonId: fixture.seasonId,
      type: "home",
      size: "m",
      condition: 7,
      photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
    });
    expect(response.statusCode).toBe(201);
    return collectionSaveResponseSchema.parse(response.json()).jersey.id;
  }

  const openForBids = (owner: Collector, jerseyId: string, on = true) =>
    call(owner, "PATCH", `/v1/collection/jerseys/${jerseyId}/bidding`, { biddingEnabled: on });

  async function bid(bidder: Collector, jerseyId: string) {
    const response = await call(bidder, "POST", `/v1/collection/jerseys/${jerseyId}/bids`, {
      amountDkk: 350,
    });
    expect(response.statusCode).toBe(201);
    return collectionSendBidResponseSchema.parse(response.json());
  }

  const answer = (
    owner: Collector,
    sent: { conversationId: string; messageId: string },
    decision: "accept" | "decline",
  ) =>
    call(
      owner,
      "PATCH",
      `/v1/collection/conversations/${sent.conversationId}/messages/${sent.messageId}/bid`,
      { decision },
    );

  async function openJersey() {
    const owner = await collector();
    const jerseyId = await jersey(owner);
    await openForBids(owner, jerseyId);
    return { owner, jerseyId };
  }

  const pushesTo = (who: Collector) => sender.sent.filter((push) => push.to === who.device);

  it("tells the owner about a new bid without the amount, and opens that bid", async () => {
    const { owner, jerseyId } = await openJersey();
    const bidder = await collector();

    const sent = await bid(bidder, jerseyId);

    expect(pushesTo(owner)).toEqual([
      {
        to: owner.device,
        title: "Nyt bud på din trøje",
        body: `${bidder.handle} har budt på F.C. København, Hjemme · 2023/24.`,
        data: { type: "conversation", ...sent },
      },
    ]);
    expect(pushesTo(bidder)).toEqual([]);
  });

  it("tells the bidder the answer, and the others that the jersey went elsewhere", async () => {
    const { owner, jerseyId } = await openJersey();
    const [first, second] = [await collector(), await collector()];
    const firstBid = await bid(first, jerseyId);
    await bid(second, jerseyId);
    sender.sent.length = 0;

    await answer(owner, firstBid, "accept");

    expect(pushesTo(first).map((push) => push.title)).toEqual(["Dit bud er accepteret"]);
    expect(pushesTo(second).map((push) => [push.title, push.body])).toEqual([
      ["Dit bud er afvist", "Trøjen er gået til en anden samler."],
    ]);
    expect(pushesTo(owner)).toEqual([]);
  });

  it("opens Send bud again after a plain decline", async () => {
    const { owner, jerseyId } = await openJersey();
    const bidder = await collector();
    const sent = await bid(bidder, jerseyId);
    sender.sent.length = 0;

    await answer(owner, sent, "decline");

    expect(pushesTo(bidder).map((push) => push.data)).toEqual([{ type: "send-bid", jerseyId }]);
  });

  it("tells the other Collector about each message, without its text", async () => {
    const [from, to] = [await collector(), await collector()];

    for (const text of ["Hej", "Er den til salg?"]) {
      const response = await call(from, "POST", `/v1/collection/peers/${to.id}/messages`, { text });
      expect(response.statusCode).toBe(201);
    }

    expect(pushesTo(to).map((push) => [push.title, push.body])).toEqual([
      [`Ny besked fra ${from.handle}`, "Tryk for at læse og svare."],
      [`Ny besked fra ${from.handle}`, "Tryk for at læse og svare."],
    ]);
    expect(pushesTo(from)).toEqual([]);
  });

  it("follows the topic switch and the push switch", async () => {
    const { owner, jerseyId } = await openJersey();
    const { db, pool } = createDb(DATABASE_URL);
    await saveNotificationPrefs(db, owner.id, { push: { bids: false } });
    await pool.end();

    await bid(await collector(), jerseyId);
    expect(pushesTo(owner)).toEqual([]);

    await call(owner, "PATCH", "/v1/identity/prefs", { pushEnabled: false });
    const from = await collector();
    await call(from, "POST", `/v1/collection/peers/${owner.id}/messages`, {
      text: "Hej",
    });
    expect(pushesTo(owner)).toEqual([]);
  });

  it("says nothing about a Collector's own action or across a block", async () => {
    const [owner, other] = [await collector(), await collector()];
    const gate = app.get(PushGate);
    const message = {
      kind: "message-new" as const,
      recipientId: owner.id,
      actorHandle: other.handle,
      conversationId: "a0000000-0000-4000-8000-000000000001",
    };

    await gate.send({ ...message, actorId: owner.id, messageId: "own" });
    const started = await call(other, "POST", `/v1/collection/peers/${owner.id}/messages`, {
      text: "Hej",
    });
    expect(started.statusCode).toBe(201);
    sender.sent.length = 0;
    await call(owner, "POST", `/v1/moderation/peers/${other.id}/block`);
    await gate.send({ ...message, actorId: other.id, messageId: "blocked" });

    expect(sender.sent).toEqual([]);
  });

  it("pushes a wished jersey once, when it opens for bids", async () => {
    const watcher = await collector();
    expect((await call(watcher, "POST", "/v1/billing/trial")).statusCode).toBeLessThan(300);
    const wish = await call(watcher, "POST", "/v1/wishlist/entries", {
      clubId: fixture.wishedClubId,
      seasonId: fixture.seasonId,
    });
    expect(wish.statusCode).toBe(201);
    const owner = await collector();
    const jerseyId = await jersey(owner, fixture.wishedClubId);
    expect(pushesTo(watcher)).toEqual([]);

    await openForBids(owner, jerseyId);
    await vi.waitFor(() => expect(pushesTo(watcher)).toHaveLength(1));
    await openForBids(owner, jerseyId, false);
    await openForBids(owner, jerseyId);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(pushesTo(watcher)).toEqual([
      {
        to: watcher.device,
        title: "Din ønskede trøje er dukket op",
        body: "Tryk for at se trøjen.",
        data: { type: "jersey", jerseyId },
      },
    ]);
  });

  it("tells each Collector with the jersey as Favorit once when it opens, behind their switch", async () => {
    const owner = await collector();
    const jerseyId = await jersey(owner);
    const [fan, quiet] = [await collector(), await collector()];
    for (const who of [fan, quiet]) {
      const added = await call(who, "POST", "/v1/collection/favorites", {
        userJerseyId: jerseyId,
      });
      expect(added.statusCode).toBeLessThan(300);
    }
    const { db, pool } = createDb(DATABASE_URL);
    await saveNotificationPrefs(db, quiet.id, { push: { favoriteOpened: false } });
    await pool.end();

    await openForBids(owner, jerseyId);
    await vi.waitFor(() => expect(pushesTo(fan)).toHaveLength(1));
    await openForBids(owner, jerseyId, false);
    await openForBids(owner, jerseyId);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(pushesTo(fan).map((push) => push.title)).toEqual(["En favorit er åben for bud"]);
    expect(pushesTo(quiet)).toEqual([]);
    expect(pushesTo(owner)).toEqual([]);
  });

  it("keeps unapproved words away from a sender that reaches phones", async () => {
    const { owner, jerseyId } = await openJersey();
    // Every kind's words are approved today, so the rule is shown on one marked as not yet.
    const bidRule = PUSH_RULES["bid-new"];
    bidRule.copyApproved = false;
    Object.defineProperty(sender, "reachesPhones", { value: true, configurable: true });
    try {
      await bid(await collector(), jerseyId);
      expect(sender.sent).toEqual([]);

      await app.get(PushGate).send({
        kind: "sorting-done",
        recipientId: owner.id,
        sessionId: "a0000000-0000-4000-8000-000000000002",
      });
      expect(pushesTo(owner).map((push) => push.title)).toEqual(["Bunkerne er klar"]);
    } finally {
      Object.defineProperty(sender, "reachesPhones", { value: false, configurable: true });
      bidRule.copyApproved = true;
    }
  });
});
