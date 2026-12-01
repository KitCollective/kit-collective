import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectionJerseysSchema, identitySessionSchema } from "@kit/api-contract";
import {
  authThrottleHit,
  catalogLabel,
  collectionShortcut,
  conversation,
  conversationMessage,
  conversationParticipant,
  createDb,
  type Db,
  entitlement,
  resetDatabase,
  teamSeason,
  user,
  userJersey,
  userJerseyFavorite,
  userJerseyPatch,
  userJerseyPhoto,
  wishlistEntry,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { createMemoryObjectStore } from "../dist/collection/object-store.js";
import { insertLocalFixtureCatalog } from "../dist/e2e/local-catalog.js";
import {
  TEST_COLLECTOR_ID,
  TEST_DATA_CATALOG,
  TEST_JERSEYS,
  TEST_PEER_ID,
  TEST_SECOND_PEER_HANDLE,
  TEST_SECOND_PEER_ID,
  TEST_TWO_BIDDER_BIDS,
  TEST_UNANSWERED_BID,
} from "../dist/e2e/test-data.fixture.js";
import { applyTestData } from "../dist/e2e/test-data.js";
import { assertTestDataDatabaseAllowed } from "../dist/e2e/test-data-guard.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const CREDENTIALS = {
  collector: { email: "e2e-collector@test.kitcollective", password: "collector-pass-1" },
  peer: { email: "e2e-peer@test.kitcollective", password: "peer-pass-1" },
};

const BYSTANDER_ID = "0b57a4de-0000-4000-8000-000000000001";

/** A Collector the command must never touch, with one row of every kind it resets. */
async function insertBystander(db: Db): Promise<void> {
  await db.insert(user).values({
    id: BYSTANDER_ID,
    email: "bystander@test.kitcollective",
    passwordHash: "hash",
    handle: "bystander",
    name: "bystander",
  });
  const [side] = await db.select().from(teamSeason).limit(1);
  const [jersey] = await db
    .insert(userJersey)
    .values({
      userId: BYSTANDER_ID,
      clubId: side!.clubId,
      seasonId: side!.seasonId,
      type: "home",
      size: "m",
      condition: 7,
    })
    .returning({ id: userJersey.id });
  await db.insert(userJerseyPhoto).values({
    userJerseyId: jersey!.id,
    objectKey: `user/${BYSTANDER_ID}/${jersey!.id}/p/grid.jpg`,
    role: "front",
    source: "gallery",
  });
  await db.insert(wishlistEntry).values({ userId: BYSTANDER_ID, clubId: side!.clubId });
  await db.insert(entitlement).values({ userId: BYSTANDER_ID, source: null, trialUsed: true });
  await db
    .insert(collectionShortcut)
    .values({ userId: BYSTANDER_ID, name: "Mine", clubId: side!.clubId });
}

async function snapshot(db: Db, userIds: string[]) {
  const jerseys = await db
    .select()
    .from(userJersey)
    .where(inArray(userJersey.userId, userIds))
    .orderBy(asc(userJersey.id));
  const jerseyIds = jerseys.map((row) => row.id);
  return {
    users: await db.select().from(user).where(inArray(user.id, userIds)).orderBy(asc(user.id)),
    jerseys,
    photos: jerseyIds.length
      ? await db
          .select()
          .from(userJerseyPhoto)
          .where(inArray(userJerseyPhoto.userJerseyId, jerseyIds))
          .orderBy(asc(userJerseyPhoto.id))
      : [],
    wishlist: await db
      .select()
      .from(wishlistEntry)
      .where(inArray(wishlistEntry.userId, userIds))
      .orderBy(asc(wishlistEntry.id)),
    entitlements: await db
      .select()
      .from(entitlement)
      .where(inArray(entitlement.userId, userIds))
      .orderBy(asc(entitlement.userId)),
    shortcuts: await db
      .select()
      .from(collectionShortcut)
      .where(inArray(collectionShortcut.userId, userIds))
      .orderBy(asc(collectionShortcut.id)),
    conversations: await db
      .select()
      .from(conversation)
      .where(
        or(
          inArray(conversation.lowerCollectorId, userIds),
          inArray(conversation.upperCollectorId, userIds),
        ),
      )
      .orderBy(asc(conversation.id)),
    messages: await db
      .select()
      .from(conversationMessage)
      .where(inArray(conversationMessage.senderId, userIds))
      .orderBy(asc(conversationMessage.id)),
  };
}

const TEST_IDS = [TEST_COLLECTOR_ID, TEST_PEER_ID, TEST_SECOND_PEER_ID];

const SNAPSHOT_KEYS = [
  "users",
  "jerseys",
  "photos",
  "wishlist",
  "entitlements",
  "shortcuts",
  "conversations",
  "messages",
] as const;

/** Row identity and content without the fields a re-run refreshes. */
function stable(rows: Array<Record<string, unknown>>) {
  return rows.map(({ createdAt: _c, updatedAt: _u, passwordHash: _p, ...rest }) => rest);
}

describe("device-flow test data", () => {
  let db: Db;
  let closePool: () => Promise<void>;
  const objectStore = createMemoryObjectStore();

  beforeAll(() => {
    const created = createDb(DATABASE_URL);
    db = created.db;
    closePool = () => created.pool.end();
  });

  afterAll(async () => {
    await closePool();
  });

  beforeEach(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    await insertLocalFixtureCatalog(db);
    await insertBystander(db);
  });

  it("puts the test Collectors into the known state", async () => {
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });

    const own = await db.select().from(userJersey).where(eq(userJersey.userId, TEST_COLLECTOR_ID));
    expect(own).toHaveLength(4);
    expect(own.filter((row) => row.clubId !== null)).toHaveLength(3);
    expect(own.filter((row) => row.nationalTeamId !== null)).toHaveLength(1);
    expect(own.filter((row) => row.private)).toHaveLength(1);
    expect(own.filter((row) => row.biddingEnabled)).toHaveLength(0);

    // The peer holds an open-for-bid jersey with size, condition, player and badge (KIT-294), and a
    // public jersey that is not open for bid.
    const peerJerseys = await db
      .select()
      .from(userJersey)
      .where(eq(userJersey.userId, TEST_PEER_ID))
      .orderBy(asc(userJersey.id));
    expect(peerJerseys.map((row) => row.id)).toEqual([TEST_JERSEYS[4]!.id, TEST_JERSEYS[5]!.id]);
    const [openForBid, notOpenForBid] = peerJerseys;
    expect(openForBid).toMatchObject({
      private: false,
      biddingEnabled: true,
      size: TEST_JERSEYS[4]!.size,
      condition: TEST_JERSEYS[4]!.condition,
    });
    expect(notOpenForBid).toMatchObject({ private: false, biddingEnabled: false });
    const [playerLabelRow] = await db
      .select()
      .from(catalogLabel)
      .where(
        and(
          eq(catalogLabel.entityType, "player"),
          eq(catalogLabel.text, TEST_DATA_CATALOG.players[0]),
        ),
      );
    expect(openForBid!.playerId).toBe(playerLabelRow!.entityId);
    expect(notOpenForBid!.playerId).toBeNull();
    const peerPatches = await db
      .select({ userJerseyId: userJerseyPatch.userJerseyId, patchId: userJerseyPatch.patchId })
      .from(userJerseyPatch)
      .where(inArray(userJerseyPatch.userJerseyId, [openForBid!.id, notOpenForBid!.id]));
    const [badgeLabelRow] = await db
      .select()
      .from(catalogLabel)
      .where(
        and(
          eq(catalogLabel.entityType, "patch"),
          eq(catalogLabel.text, TEST_DATA_CATALOG.badges[0]),
        ),
      );
    expect(peerPatches).toEqual([
      { userJerseyId: openForBid!.id, patchId: badgeLabelRow!.entityId },
    ]);

    const photos = await db
      .select()
      .from(userJerseyPhoto)
      .where(
        inArray(
          userJerseyPhoto.userJerseyId,
          [...own, ...peerJerseys].map((row) => row.id),
        ),
      );
    expect(photos.length).toBeGreaterThanOrEqual(5);
    for (const photo of photos) {
      expect(await objectStore.objectExists(photo.objectKey)).toBe(true);
    }

    expect(
      await db.select().from(wishlistEntry).where(eq(wishlistEntry.userId, TEST_COLLECTOR_ID)),
    ).toHaveLength(1);

    const [comp] = await db
      .select()
      .from(entitlement)
      .where(eq(entitlement.userId, TEST_COLLECTOR_ID));
    expect(comp?.source).toBe("comp");
    expect(comp!.expires!.getTime()).toBeGreaterThan(Date.now());

    // The peer never had Plus, so Ønsker shows what Plus does; a spent trial would read as lapsed.
    const [peerEntitlement] = await db
      .select()
      .from(entitlement)
      .where(eq(entitlement.userId, TEST_PEER_ID));
    expect(peerEntitlement).toMatchObject({ source: null, trialUsed: false });

    // Buds wait unanswered on the Collector's jerseys: one bidder on the first jersey (KIT-286),
    // two different bidders on the second (KIT-287).
    const bidThreads = await db.select().from(conversation).orderBy(asc(conversation.id));
    expect(bidThreads.map((row) => row.id)).toEqual([
      TEST_UNANSWERED_BID.conversationId,
      TEST_TWO_BIDDER_BIDS[1]!.conversationId,
    ]);
    expect(await db.select().from(conversationParticipant)).toHaveLength(4);
    // The Bud, not the Conversation, carries the UserJersey (one Conversation per pair, KIT-295).
    const bids = await db.select().from(conversationMessage).orderBy(asc(conversationMessage.id));
    expect(bids).toHaveLength(3);
    expect(bids.every((bid) => bid.kind === "bid" && bid.bidStatus === "pending")).toBe(true);
    expect(bids[0]).toMatchObject({
      id: TEST_UNANSWERED_BID.messageId,
      senderId: TEST_PEER_ID,
      userJerseyId: TEST_UNANSWERED_BID.jerseyId,
      bidAmountDkk: TEST_UNANSWERED_BID.amountDkk,
    });
    const twoBidderJerseyId = TEST_TWO_BIDDER_BIDS[0]!.jerseyId;
    const onTwoBidderJersey = bids.filter((bid) => bid.userJerseyId === twoBidderJerseyId);
    expect(onTwoBidderJersey.map((bid) => bid.senderId).sort()).toEqual(
      [TEST_PEER_ID, TEST_SECOND_PEER_ID].sort(),
    );
    expect(twoBidderJerseyId).not.toBe(TEST_UNANSWERED_BID.jerseyId);
    // The second bidder's Bud is the newer one.
    const [newest] = [...onTwoBidderJersey].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    expect(newest?.senderId).toBe(TEST_SECOND_PEER_ID);
    const [secondPeer] = await db.select().from(user).where(eq(user.id, TEST_SECOND_PEER_ID));
    expect(secondPeer?.handle).toBe(TEST_SECOND_PEER_HANDLE);
  });

  it("hangs a jersey in each of twelve seasons of one club when a flow asks for it", async () => {
    await applyTestData({ db, objectStore, credentials: CREDENTIALS, manySeasons: true });

    const hung = await db
      .select()
      .from(userJersey)
      .where(eq(userJersey.userId, TEST_SECOND_PEER_ID));
    expect(hung).toHaveLength(12);
    expect(new Set(hung.map((row) => row.seasonId)).size).toBe(12);
    expect(new Set(hung.map((row) => row.clubId)).size).toBe(1);
    expect(hung.filter((row) => row.biddingEnabled).length).toBeGreaterThan(0);
    expect(hung.some((row) => row.private)).toBe(false);

    // The next flow resets without asking and gets the plain fixture again.
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const left = await db
      .select()
      .from(userJersey)
      .where(eq(userJersey.userId, TEST_SECOND_PEER_ID));
    expect(left).toHaveLength(0);
  });

  it("is idempotent: a second run leaves the same rows", async () => {
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const first = await snapshot(db, TEST_IDS);
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const second = await snapshot(db, TEST_IDS);

    for (const key of SNAPSHOT_KEYS) {
      expect(stable(second[key])).toEqual(stable(first[key]));
    }
  });

  it("removes what a flow run left behind", async () => {
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const before = await snapshot(db, TEST_IDS);

    // What the flows leave behind (an added UserJersey, a bid thread), plus stray rows no flow
    // writes today (a favourite, a new Ønske), so the reset is proven against more than it needs.
    const [side] = await db.select().from(teamSeason).limit(1);
    const [added] = await db
      .insert(userJersey)
      .values({
        userId: TEST_COLLECTOR_ID,
        clubId: side!.clubId,
        seasonId: side!.seasonId,
        type: "home",
        size: "m",
        condition: 7,
      })
      .returning({ id: userJersey.id });
    await db.insert(userJerseyPhoto).values({
      userJerseyId: added!.id,
      objectKey: `user/${TEST_COLLECTOR_ID}/${added!.id}/p/grid.jpg`,
      role: "front",
      source: "gallery",
    });
    await db
      .insert(userJerseyFavorite)
      .values({ collectorId: BYSTANDER_ID, userJerseyId: added!.id });
    const [peerJersey] = await db
      .select()
      .from(userJersey)
      .where(eq(userJersey.id, TEST_JERSEYS[4]!.id));
    // The pair already has the fixture's Conversation, and a pair has one Conversation (KIT-295),
    // so the flow's Bud lands in that one.
    await db.insert(conversationMessage).values({
      conversationId: TEST_UNANSWERED_BID.conversationId,
      senderId: TEST_COLLECTOR_ID,
      kind: "bid",
      bidAmountDkk: 250,
      bidStatus: "pending",
      userJerseyId: peerJersey!.id,
      jerseyClubId: peerJersey!.clubId,
      jerseyNationalTeamId: peerJersey!.nationalTeamId,
      jerseySeasonId: peerJersey!.seasonId,
      jerseyType: peerJersey!.type,
      jerseySize: peerJersey!.size,
    });
    await db.insert(wishlistEntry).values({ userId: TEST_COLLECTOR_ID, type: "away" });
    await db
      .update(userJersey)
      .set({ private: true, biddingEnabled: false })
      .where(eq(userJersey.id, peerJersey!.id));

    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const after = await snapshot(db, TEST_IDS);

    for (const key of SNAPSHOT_KEYS) {
      expect(stable(after[key])).toEqual(stable(before[key]));
    }
    // The flow's own Bud is gone; only the fixture's Conversations and unanswered Buds are left.
    expect(
      await db.select({ id: conversation.id }).from(conversation).orderBy(asc(conversation.id)),
    ).toEqual(
      [TEST_UNANSWERED_BID.conversationId, TEST_TWO_BIDDER_BIDS[1]!.conversationId].map((id) => ({
        id,
      })),
    );
    expect(
      await db
        .select({ id: conversationMessage.id })
        .from(conversationMessage)
        .orderBy(asc(conversationMessage.id)),
    ).toEqual(
      [TEST_UNANSWERED_BID.messageId, ...TEST_TWO_BIDDER_BIDS.map((bid) => bid.messageId)]
        .sort()
        .map((id) => ({ id })),
    );
  });

  it("restores the Collector's own jerseys after the collection flow edited one", async () => {
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const before = await snapshot(db, TEST_IDS);
    const ownTypeOf = async (id: string) =>
      (await db.select({ type: userJersey.type }).from(userJersey).where(eq(userJersey.id, id)))[0]
        ?.type;

    // regression/collection.yaml changes the type of the FC København jersey from its sheet.
    const edited = TEST_JERSEYS[0]!;
    expect(edited.type).toBe("home");
    await db
      .update(userJersey)
      .set({ type: "away", updatedAt: new Date() })
      .where(eq(userJersey.id, edited.id));
    expect(await ownTypeOf(edited.id)).toBe("away");

    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const after = await snapshot(db, TEST_IDS);

    for (const key of SNAPSHOT_KEYS) {
      expect(stable(after[key])).toEqual(stable(before[key]));
    }
    expect(await ownTypeOf(edited.id)).toBe("home");
    // Samling's lock needs the one private jersey back as it was.
    expect(after.jerseys.filter((row) => row.private).map((row) => row.id)).toEqual([
      TEST_JERSEYS[3]!.id,
    ]);
  });

  it("restores the incoming pending Bud after the inbox flow accepted it", async () => {
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const before = await snapshot(db, TEST_IDS);
    const { conversationId, messageId, jerseyId } = TEST_UNANSWERED_BID;
    const participants = () =>
      db
        .select()
        .from(conversationParticipant)
        .where(eq(conversationParticipant.conversationId, conversationId))
        .orderBy(asc(conversationParticipant.userId));
    const participantsBefore = await participants();

    // What the inbox flow leaves behind (regression/inbox.yaml, slices/KIT-300.yaml): the Collector
    // accepted the peer's Bud as an Accepter writes it (collection.service.ts respondToBid), and
    // then hid the thread with Slet samtale.
    const [bud] = await db
      .select()
      .from(conversationMessage)
      .where(eq(conversationMessage.id, messageId));
    await db
      .update(conversationMessage)
      .set({ bidStatus: "accepted" })
      .where(eq(conversationMessage.id, messageId));
    await db
      .update(userJersey)
      .set({ biddingEnabled: false, updatedAt: new Date() })
      .where(eq(userJersey.id, jerseyId));
    await db.insert(conversationMessage).values({
      conversationId,
      senderId: TEST_COLLECTOR_ID,
      kind: "system",
      systemReason: "bid_accepted",
      bidAmountDkk: bud!.bidAmountDkk,
      userJerseyId: jerseyId,
      jerseyClubId: bud!.jerseyClubId,
      jerseyNationalTeamId: bud!.jerseyNationalTeamId,
      jerseySeasonId: bud!.jerseySeasonId,
      jerseyType: bud!.jerseyType,
      jerseySize: bud!.jerseySize,
    });
    await db.insert(conversationMessage).values({
      conversationId,
      senderId: TEST_COLLECTOR_ID,
      kind: "text",
      body: "Tak for buddet",
    });
    await db
      .update(conversationParticipant)
      .set({ hiddenAt: new Date() })
      .where(
        and(
          eq(conversationParticipant.conversationId, conversationId),
          eq(conversationParticipant.userId, TEST_COLLECTOR_ID),
        ),
      );
    // Prove the writes above took, so the reset is what undoes them.
    const [accepted] = await db
      .select()
      .from(conversationMessage)
      .where(eq(conversationMessage.id, messageId));
    expect(accepted?.bidStatus).toBe("accepted");
    expect((await participants()).filter((row) => row.hiddenAt !== null)).toHaveLength(1);

    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    const after = await snapshot(db, TEST_IDS);

    for (const key of SNAPSHOT_KEYS) {
      expect(stable(after[key])).toEqual(stable(before[key]));
    }
    const [restored] = await db
      .select()
      .from(conversationMessage)
      .where(eq(conversationMessage.id, messageId));
    expect(restored).toMatchObject({
      kind: "bid",
      bidStatus: "pending",
      bidAmountDkk: 250,
      senderId: TEST_PEER_ID,
      userJerseyId: jerseyId,
    });
    const restoredParticipants = await participants();
    expect(restoredParticipants.every((row) => row.hiddenAt === null)).toBe(true);
    expect(restoredParticipants.map((row) => row.userId)).toEqual(
      participantsBefore.map((row) => row.userId),
    );
    // The thread holds exactly the fixture's Buds for the pair: no system line, no plain message.
    expect(
      await db
        .select({ id: conversationMessage.id, kind: conversationMessage.kind })
        .from(conversationMessage)
        .where(eq(conversationMessage.conversationId, conversationId))
        .orderBy(asc(conversationMessage.id)),
    ).toEqual(
      [TEST_UNANSWERED_BID.messageId, TEST_TWO_BIDDER_BIDS[0]!.messageId]
        .sort()
        .map((id) => ({ id, kind: "bid" })),
    );
  });

  it("forgets the sign-in code requests of the test Collectors, so a long run is never throttled", async () => {
    const collectorEmail = CREDENTIALS.collector.email.toLowerCase();
    await db.insert(authThrottleHit).values([
      ...Array.from({ length: 5 }, () => ({
        bucket: "email_request",
        bucketKey: collectorEmail,
      })),
      { bucket: "email_failure", bucketKey: collectorEmail },
      { bucket: "email_request", bucketKey: "someone.else@example.test" },
    ]);

    await applyTestData({ db, objectStore, credentials: CREDENTIALS });

    expect(
      await db
        .select({ bucket: authThrottleHit.bucket, bucketKey: authThrottleHit.bucketKey })
        .from(authThrottleHit),
    ).toEqual([{ bucket: "email_request", bucketKey: "someone.else@example.test" }]);
  });

  it("changes only the test Collectors", async () => {
    const before = await snapshot(db, [BYSTANDER_ID]);
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });
    expect(await snapshot(db, [BYSTANDER_ID])).toEqual(before);
    expect(await db.select({ id: user.id }).from(user)).toHaveLength(4);
  });

  it("refuses when the test Collector's e-mail belongs to another Collector", async () => {
    await db.insert(user).values({
      email: CREDENTIALS.collector.email,
      passwordHash: "hash",
      handle: "someone-real",
      name: "someone-real",
    });
    await expect(applyTestData({ db, objectStore, credentials: CREDENTIALS })).rejects.toThrow(
      /belongs to another Collector/,
    );
    expect(await db.select().from(userJersey).where(eq(userJersey.userId, TEST_PEER_ID))).toEqual(
      [],
    );
  });

  it("fails without writing when a catalog side is missing", async () => {
    await db.delete(catalogLabel).where(eq(catalogLabel.text, TEST_DATA_CATALOG.nationalTeams[0]!));
    await expect(applyTestData({ db, objectStore, credentials: CREDENTIALS })).rejects.toThrow(
      new RegExp(TEST_DATA_CATALOG.nationalTeams[0]!),
    );
    expect(await db.select({ id: user.id }).from(user)).toHaveLength(1);
  });

  it("fails without writing when the fixture player or badge is missing from the catalog", async () => {
    for (const [label, entityType] of [
      [TEST_DATA_CATALOG.players[0], "player"],
      [TEST_DATA_CATALOG.badges[0], "patch"],
    ] as const) {
      await resetDatabase(DATABASE_URL, migrationsFolder);
      await insertLocalFixtureCatalog(db);
      await db
        .delete(catalogLabel)
        .where(and(eq(catalogLabel.entityType, entityType), eq(catalogLabel.text, label)));
      await expect(applyTestData({ db, objectStore, credentials: CREDENTIALS })).rejects.toThrow(
        new RegExp(label),
      );
      expect(await db.select({ id: user.id }).from(user)).toHaveLength(0);
    }
  });

  it("lets the test Collector sign in with the configured credentials", async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    delete process.env.R2_ENDPOINT;
    await applyTestData({ db, objectStore, credentials: CREDENTIALS });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    try {
      const response = await app.inject({
        method: "POST",
        url: "/v1/identity/login",
        payload: CREDENTIALS.collector,
      });
      expect(response.statusCode).toBeLessThan(300);
      const session = identitySessionSchema.parse(JSON.parse(response.body));
      expect(session.user.id).toBe(TEST_COLLECTOR_ID);

      // KIT-287: one bidder on the first jersey (it opens the thread), two on the second (it
      // opens Indbakke filtered to the jersey), the newest bidder's initial first.
      const listed = await app.inject({
        method: "GET",
        url: "/v1/collection/jerseys",
        headers: { authorization: `Bearer ${session.accessToken}` },
      });
      const jerseys = collectionJerseysSchema.parse(JSON.parse(listed.body)).jerseys;
      const oneBidder = jerseys.find((jersey) => jersey.id === TEST_UNANSWERED_BID.jerseyId);
      expect(oneBidder).toMatchObject({
        unansweredBidCount: 1,
        unansweredBidderInitials: ["E"],
        unansweredBidConversationId: TEST_UNANSWERED_BID.conversationId,
      });
      const twoBidders = jerseys.find((jersey) => jersey.id === TEST_TWO_BIDDER_BIDS[0]!.jerseyId);
      expect(twoBidders).toMatchObject({
        unansweredBidCount: 2,
        unansweredBidderInitials: [TEST_SECOND_PEER_HANDLE[0]!.toUpperCase(), "E"],
        unansweredBidConversationId: null,
      });
    } finally {
      await app.close();
    }
  });
});

describe("device-flow test data database guard", () => {
  const staging = "postgresql://kit:secret@203.0.113.7:5432/kitcollective?sslmode=require";

  it("refuses when no target is declared", () => {
    expect(() => assertTestDataDatabaseAllowed({ databaseUrl: staging })).toThrow(
      /E2E_TEST_DATA_TARGET/,
    );
  });

  it("refuses production as the target", () => {
    expect(() =>
      assertTestDataDatabaseAllowed({ databaseUrl: staging, target: "production" }),
    ).toThrow(/production/);
  });

  it("refuses a URL that is the production database, whatever target is declared", () => {
    expect(() =>
      assertTestDataDatabaseAllowed({
        databaseUrl: staging,
        target: "staging",
        productionDatabaseUrl: "postgres://other:pw@203.0.113.7:5432/kitcollective",
      }),
    ).toThrow(/production/);
  });

  it("refuses a URL that names production in its host or database", () => {
    for (const databaseUrl of [
      "postgresql://kit:pw@db.production.internal:5432/kitcollective?sslmode=require",
      "postgresql://kit:pw@203.0.113.9:5432/kc_prod?sslmode=require",
    ]) {
      expect(() => assertTestDataDatabaseAllowed({ databaseUrl, target: "staging" })).toThrow(
        /production/,
      );
    }
  });

  it("refuses on a production process, whatever target is declared", () => {
    expect(() =>
      assertTestDataDatabaseAllowed({
        databaseUrl: staging,
        target: "staging",
        nodeEnv: "production",
      }),
    ).toThrow(/production/);
  });

  it("allows staging, and a local test database", () => {
    expect(() =>
      assertTestDataDatabaseAllowed({
        databaseUrl: staging,
        target: "staging",
        productionDatabaseUrl: "postgresql://kit:pw@203.0.113.99:5432/kitcollective",
      }),
    ).not.toThrow();
    expect(() =>
      assertTestDataDatabaseAllowed({ databaseUrl: DATABASE_URL, target: "local" }),
    ).not.toThrow();
  });
});
