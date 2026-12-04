import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminStaffAuditListSchema,
  collectionConversationDetailSchema,
  collectionSaveResponseSchema,
  collectionSendBidResponseSchema,
  identitySessionSchema,
  wishlistMatchPreviewSchema,
} from "@kit/api-contract";
import {
  authThrottleHit,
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
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { PushGate } from "../dist/notify/push/push-gate.service.js";
import { PUSH_SENDER } from "../dist/notify/push/push-sender.adapter.js";
import { RecordingPushSender } from "../dist/notify/push/recording-push.adapter.js";
import { recordedMails, resetRecordedMails } from "../dist/notify/recording-mailer.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAUGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";

type Account = { id: string; email: string; token: string; device: string };

/** For other Collectors a suspended Collector works as a blocked one does (ADR-0074, ticket 28). */
describe("A suspended Collector is gone for everyone else", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  const sender = new RecordingPushSender();
  let staff: Account;
  let suspended: Account;
  let viewer: Account;
  let third: Account;
  /** Conversation pairs store the lower id first: one peer on each side of the suspended one. */
  let lowerPeer: Account;
  let upperPeer: Account;
  let clubId: string;
  let seasonId: string;
  let counter = 0;

  const as = (account: Account) => ({ authorization: `Bearer ${account.token}` });

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    expect(response.statusCode, response.body).toBe(201);
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    const account = {
      id: session.user.id,
      email,
      token: session.accessToken,
      device: `ExponentPushToken[suspend-others-${email}]`,
    };
    await db
      .insert(entitlement)
      .values({ userId: account.id, source: "comp", expires: new Date(Date.now() + 86_400_000) });
    const push = await app.inject({
      method: "PATCH",
      url: "/v1/identity/prefs",
      headers: as(account),
      payload: { pushEnabled: true },
    });
    expect(push.statusCode, push.body).toBe(200);
    const device = await app.inject({
      method: "PUT",
      url: "/v1/notify/push-devices",
      headers: as(account),
      payload: { token: account.device, platform: "ios" },
    });
    expect(device.statusCode, device.body).toBe(204);
    return account;
  }

  /** A public jersey with bids open. */
  async function openJersey(of: Account): Promise<string> {
    counter += 1;
    const saved = await app.inject({
      method: "POST",
      url: "/v1/collection/jerseys/save",
      headers: { ...as(of), "accept-language": "da" },
      payload: {
        clubId,
        seasonId,
        type: "home",
        size: counter % 2 === 0 ? "m" : "l",
        condition: 7,
        photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
      },
    });
    expect(saved.statusCode, saved.body).toBe(201);
    const jersey = collectionSaveResponseSchema.parse(JSON.parse(saved.body)).jersey;
    const opened = await app.inject({
      method: "PATCH",
      url: `/v1/collection/jerseys/${jersey.id}/bidding`,
      headers: as(of),
      payload: { biddingEnabled: true },
    });
    expect(opened.statusCode, opened.body).toBe(200);
    return jersey.id;
  }

  async function bid(from: Account, jerseyId: string, amountDkk: number) {
    const response = await app.inject({
      method: "POST",
      url: `/v1/collection/jerseys/${jerseyId}/bids`,
      headers: as(from),
      payload: { amountDkk },
    });
    expect(response.statusCode, response.body).toBe(201);
    return collectionSendBidResponseSchema.parse(JSON.parse(response.body));
  }

  async function staffAction(action: "suspend" | "lift", reason: string) {
    const response = await app.inject({
      method: "POST",
      url: `/v1/admin/collectors/${suspended.id}/${action}`,
      headers: as(staff),
      payload: { reason },
    });
    expect(response.statusCode, response.body).toBe(200);
  }

  /** Signs the Collector in again: the suspension ended every session they had. */
  async function signInAgain() {
    await db.delete(authThrottleHit);
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email: suspended.email, password: "password123" },
    });
    expect(response.statusCode, response.body).toBe(200);
    suspended.token = identitySessionSchema.parse(JSON.parse(response.body)).accessToken;
  }

  const suspend = () => staffAction("suspend", "Spam in bids");
  async function lift() {
    await staffAction("lift", "Talked it through");
    await signInAgain();
  }

  function get(url: string, who: Account = viewer) {
    return app.inject({ method: "GET", url, headers: { ...as(who), "accept-language": "da" } });
  }

  /** Whether the answer `who` gets mentions `id`; a refused answer mentions nothing. */
  async function mentions(url: string, id: string, who: Account = viewer): Promise<boolean> {
    const response = await get(url, who);
    if (response.statusCode === 404) {
      return false;
    }
    expect(response.statusCode, response.body).toBe(200);
    return response.body.includes(id);
  }

  /** Shown before the suspension, gone during it, shown again after the lift. */
  async function goneWhileSuspended(read: () => Promise<boolean>) {
    expect(await read()).toBe(true);
    await suspend();
    expect(await read()).toBe(false);
    await lift();
    expect(await read()).toBe(true);
  }

  const mailsTo = (account: Account) => recordedMails.filter((mail) => mail.to === account.email);
  const pushesTo = (account: Account) => sender.sent.filter((push) => push.to === account.device);

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PUSH_SENDER)
      .useValue(sender)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("others-staff@example.com");
    suspended = await register("others-suspended@example.com");
    viewer = await register("others-viewer@example.com");
    third = await register("others-third@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    const peers: Account[] = [];
    while (!peers.some((p) => p.id < suspended.id) || !peers.some((p) => p.id > suspended.id)) {
      peers.push(await register(`others-peer-${peers.length}@example.com`));
      await db.delete(authThrottleHit);
    }
    lowerPeer = peers.find((p) => p.id < suspended.id) ?? viewer;
    upperPeer = peers.find((p) => p.id > suspended.id) ?? viewer;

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
  });

  beforeEach(() => {
    resetRecordedMails();
    sender.sent.length = 0;
  });

  afterEach(async () => {
    // Every case starts with the Collector not suspended, whatever it left.
    await db
      .update(user)
      .set({ suspendedAt: null, suspendedBy: null, suspendedReason: null })
      .where(eq(user.id, suspended.id));
    await signInAgain();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe("other Collectors do not see them, and see them again after the lift", () => {
    it("in Search", async () => {
      const jersey = await openJersey(suspended);
      await goneWhileSuspended(() => mentions("/v1/collection/discover/jerseys", jersey));
    });

    it("on their Peer profile and its jerseys", async () => {
      const jersey = await openJersey(suspended);
      await goneWhileSuspended(() => mentions(`/v1/identity/peers/${suspended.id}`, suspended.id));
      await goneWhileSuspended(() =>
        mentions(`/v1/collection/peers/${suspended.id}/jerseys`, jersey),
      );
    });

    it("on the UserJersey detail", async () => {
      const jersey = await openJersey(suspended);
      await goneWhileSuspended(() => mentions(`/v1/collection/jerseys/${jersey}/peer`, jersey));
    });

    it("as a Wishlist match", async () => {
      const jersey = await openJersey(suspended);
      await goneWhileSuspended(async () => {
        const response = await app.inject({
          method: "POST",
          url: "/v1/wishlist/matches/preview",
          headers: as(viewer),
          payload: { clubId },
        });
        expect(response.statusCode, response.body).toBe(200);
        return wishlistMatchPreviewSchema
          .parse(JSON.parse(response.body))
          .matches.some((match) => match.jerseyId === jersey);
      });
    });

    it("in the Conversation list", async () => {
      const sent = await app.inject({
        method: "POST",
        url: `/v1/collection/peers/${suspended.id}/messages`,
        headers: as(viewer),
        payload: { text: "Hej" },
      });
      expect(sent.statusCode, sent.body).toBe(201);
      const { conversationId } = JSON.parse(sent.body);
      await goneWhileSuspended(() => mentions("/v1/collection/conversations", conversationId));
    });
  });

  describe("their pending Bids", () => {
    it("are declined, sent and received, and stay declined after the lift", async () => {
      const theirJersey = await openJersey(suspended);
      const otherJersey = await openJersey(third);
      const lowerJersey = await openJersey(lowerPeer);
      const received = await bid(upperPeer, theirJersey, 400);
      const sent = await bid(suspended, lowerJersey, 300);
      const untouched = await bid(viewer, otherJersey, 350);

      await suspend();
      await lift();

      const status = async (who: Account, ids: { conversationId: string; messageId: string }) => {
        const response = await get(`/v1/collection/conversations/${ids.conversationId}`, who);
        expect(response.statusCode, response.body).toBe(200);
        return collectionConversationDetailSchema
          .parse(JSON.parse(response.body))
          .messages.find((message) => message.id === ids.messageId)?.bidStatus;
      };
      expect(await status(upperPeer, received)).toBe("declined");
      expect(await status(lowerPeer, sent)).toBe("declined");
      expect(await status(viewer, untouched)).toBe("pending");

      const audit = await get(`/v1/admin/audit?targetId=${suspended.id}`, staff);
      const suspendRow = adminStaffAuditListSchema
        .parse(JSON.parse(audit.body))
        .rows.find((row) => row.action === "user.suspended");
      expect(suspendRow?.after).toMatchObject({ bidsDeclined: 2 });
    });

    it("are declined without a mail or push to either side", async () => {
      const theirJersey = await openJersey(suspended);
      const otherJersey = await openJersey(third);
      await bid(viewer, theirJersey, 400);
      await bid(suspended, otherJersey, 300);
      resetRecordedMails();
      sender.sent.length = 0;

      await suspend();

      for (const account of [viewer, suspended, third]) {
        expect(mailsTo(account)).toEqual([]);
        expect(pushesTo(account)).toEqual([]);
      }
    });
  });

  describe("mail and push", () => {
    it("send no mail to them while suspended", async () => {
      const before = await openJersey(suspended);
      const takeDown = (jersey: string) =>
        app.inject({
          method: "DELETE",
          url: `/v1/admin/collectors/${suspended.id}/jerseys/${jersey}`,
          headers: as(staff),
          payload: { reason: "Photos from a shop" },
        });
      const shown = await takeDown(before);
      expect(shown.statusCode, shown.body).toBe(204);
      expect(mailsTo(suspended)).toHaveLength(1);

      const during = await openJersey(suspended);
      await suspend();
      resetRecordedMails();
      const quiet = await takeDown(during);
      expect(quiet.statusCode, quiet.body).toBe(204);
      expect(mailsTo(suspended)).toEqual([]);
    });

    it("send no push to them, and none to anyone about them, while suspended", async () => {
      const gate = app.get(PushGate);
      const toThem = () =>
        gate.send({
          kind: "sorting-done",
          recipientId: suspended.id,
          sessionId: "a0000000-0000-4000-8000-000000000028",
        });
      const aboutThem = () =>
        gate.send({
          kind: "message-new",
          recipientId: viewer.id,
          actorId: suspended.id,
          actorHandle: "others",
          conversationId: "a0000000-0000-4000-8000-000000000281",
          messageId: "a0000000-0000-4000-8000-000000000282",
        });

      await suspend();
      await toThem();
      await aboutThem();
      expect(pushesTo(suspended)).toEqual([]);
      expect(pushesTo(viewer)).toEqual([]);

      await lift();
      await toThem();
      await aboutThem();
      expect(pushesTo(suspended)).toHaveLength(1);
      expect(pushesTo(viewer)).toHaveLength(1);
    });
  });
});
