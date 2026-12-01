import {
  authEvent,
  authThrottleHit,
  catalogLabel,
  collectionShortcut,
  conversation,
  conversationMessage,
  conversationParticipant,
  type Db,
  entitlement,
  jerseyDraft,
  moderationBlock,
  moderationReport,
  season,
  session,
  teamSeason,
  user,
  userJersey,
  userJerseyFavorite,
  userJerseyPatch,
  userJerseyPhoto,
  visionLog,
  wishlistEntry,
} from "@kit/db";
import { gridPhotoObjectKey, photoPrefixFromStoredObjectKey } from "@kit/domain";
import bcrypt from "bcryptjs";
import { and, asc, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { ObjectStoreAdapter } from "../collection/object-store.js";
import { writeStripAndLightboxVariants } from "../collection/photo-derivatives.js";
import { setFixedVisionCase } from "../vision/fixed-vision.adapter.js";
import { type ResolvedSide, resolveCatalogSide } from "./catalog-side.js";
import { renderFixturePhoto } from "./fixture-photo.js";
import {
  DEFAULT_VISION_CASE,
  type FixtureJersey,
  type FixtureSide,
  MANY_SEASON_LABELS,
  MANY_SEASONS_CLUB,
  MANY_SEASONS_JERSEYS,
  TEST_COLLECTOR_HANDLE,
  TEST_COLLECTOR_ID,
  TEST_COMP_EXPIRES,
  TEST_DATA_CATALOG,
  TEST_JERSEYS,
  TEST_PEER_HANDLE,
  TEST_PEER_ID,
  TEST_SECOND_PEER_EMAIL,
  TEST_SECOND_PEER_HANDLE,
  TEST_SECOND_PEER_ID,
  TEST_SHORTCUT,
  TEST_TWO_BIDDER_BIDS,
  TEST_UNANSWERED_BID,
  TEST_WISHLIST_ENTRY,
  type VisionCase,
} from "./test-data.fixture.js";

export type TestDataCredentials = {
  collector: { email: string; password: string };
  peer: { email: string; password: string };
};

const TEST_IDS = [TEST_COLLECTOR_ID, TEST_PEER_ID, TEST_SECOND_PEER_ID];
const VARIANT_FILES = ["grid.jpg", "strip.jpg", "lightbox.jpg", "original"];

function sideKey(side: FixtureSide): string {
  return `${side.kind}:${side.label}`;
}

type FixtureCatalog = {
  sides: Map<string, ResolvedSide>;
  /** Player id by fixture label. */
  players: Map<string, string>;
  /** Patch id by fixture label. */
  badges: Map<string, string>;
};

/** The entity of this type carrying the label (or alias): a `label` row first, then lowest id. */
async function resolveEntityIdByLabel(
  db: Db,
  entityType: "player" | "patch",
  label: string,
): Promise<string | null> {
  const [match] = await db
    .select({ entityId: catalogLabel.entityId })
    .from(catalogLabel)
    .where(
      and(
        eq(catalogLabel.entityType, entityType),
        sql`lower(${catalogLabel.text}) = ${label.toLowerCase()}`,
      ),
    )
    .orderBy(desc(sql`${catalogLabel.kind} = 'label'`), asc(catalogLabel.entityId))
    .limit(1);
  return match?.entityId ?? null;
}

async function resolveFixtureCatalog(db: Db): Promise<FixtureCatalog> {
  const sides: FixtureSide[] = [
    ...TEST_DATA_CATALOG.clubs.map((label) => ({ kind: "club" as const, label })),
    ...TEST_DATA_CATALOG.nationalTeams.map((label) => ({ kind: "national_team" as const, label })),
  ];
  const resolved = new Map<string, ResolvedSide>();
  const missing: string[] = [];
  for (const side of sides) {
    const match = await resolveCatalogSide(db, side);
    if (match) {
      resolved.set(sideKey(side), match);
    } else {
      missing.push(side.label);
    }
  }
  const resolveAll = async (entityType: "player" | "patch", labels: readonly string[]) => {
    const ids = new Map<string, string>();
    for (const label of labels) {
      const id = await resolveEntityIdByLabel(db, entityType, label);
      if (id) {
        ids.set(label, id);
      } else {
        missing.push(label);
      }
    }
    return ids;
  };
  const players = await resolveAll("player", TEST_DATA_CATALOG.players);
  const badges = await resolveAll("patch", TEST_DATA_CATALOG.badges);
  if (missing.length > 0) {
    throw new Error(
      `Device-flow test data needs these catalog sides with at least one linked season, players and badges, and this catalog has none: ${missing.join(", ")}. Nothing was written.`,
    );
  }
  return { sides: resolved, players, badges };
}

async function assertIdentityFree(db: Db, credentials: TestDataCredentials): Promise<void> {
  const wanted = [
    { id: TEST_COLLECTOR_ID, email: credentials.collector.email, handle: TEST_COLLECTOR_HANDLE },
    { id: TEST_PEER_ID, email: credentials.peer.email, handle: TEST_PEER_HANDLE },
    { id: TEST_SECOND_PEER_ID, email: TEST_SECOND_PEER_EMAIL, handle: TEST_SECOND_PEER_HANDLE },
  ];
  for (const { id, email, handle } of wanted) {
    const [taken] = await db
      .select({ id: user.id })
      .from(user)
      .where(
        and(
          ne(user.id, id),
          or(sql`lower(${user.email}) = ${email.toLowerCase()}`, eq(user.handle, handle)),
        ),
      )
      .limit(1);
    if (taken) {
      throw new Error(
        `Refused: the e-mail or handle for test Collector ${handle} belongs to another Collector in this database. Nothing was written.`,
      );
    }
  }
}

function variantKeys(objectKey: string): string[] {
  const prefix = photoPrefixFromStoredObjectKey(objectKey);
  return prefix ? VARIANT_FILES.map((file) => `${prefix}${file}`) : [objectKey];
}

type SeededJersey = Omit<FixtureJersey, "side"> & { resolved: ResolvedSide };

/** One jersey per season of the long-row club, newest season first. */
async function manySeasonJerseys(db: Db): Promise<SeededJersey[]> {
  const seasons = await db
    .select({ clubId: teamSeason.clubId, seasonId: season.id, label: season.label })
    .from(catalogLabel)
    .innerJoin(teamSeason, eq(teamSeason.clubId, catalogLabel.entityId))
    .innerJoin(season, eq(season.id, teamSeason.seasonId))
    .where(and(eq(catalogLabel.entityType, "club"), eq(catalogLabel.text, MANY_SEASONS_CLUB)))
    .orderBy(desc(season.startsOn));
  if (seasons.length < MANY_SEASON_LABELS.length) {
    throw new Error(
      `Device-flow test data needs ${MANY_SEASONS_CLUB} with ${MANY_SEASON_LABELS.length} seasons, and this catalog has ${seasons.length}. Nothing was written.`,
    );
  }

  return seasons.map((row, index) => ({
    id: MANY_SEASONS_JERSEYS.jerseyId(index + 1),
    ownerId: MANY_SEASONS_JERSEYS.ownerId,
    resolved: { clubId: row.clubId, nationalTeamId: null, seasonId: row.seasonId },
    type: "home",
    size: "m",
    condition: 7,
    private: false,
    biddingEnabled: index < MANY_SEASONS_JERSEYS.openForBid,
    colour: MANY_SEASONS_JERSEYS.colour,
    photos: [{ id: MANY_SEASONS_JERSEYS.photoId(index + 1), role: "front" }],
  }));
}

/**
 * Puts the test Collectors into the known state the device flows start
 * from. Idempotent. Reads the catalog; writes only rows owned by, or pointing
 * at, the test Collectors. `vision` picks the fixed Vision answer the test
 * Collector gets from here on; omitted, it is the default (KIT-284).
 */
export async function applyTestData(input: {
  db: Db;
  objectStore: ObjectStoreAdapter;
  credentials: TestDataCredentials;
  vision?: VisionCase;
  /** Also hang a jersey in each season of the club with a long season row. */
  manySeasons?: boolean;
}): Promise<void> {
  const { db, objectStore, credentials, vision = DEFAULT_VISION_CASE } = input;
  const { sides: catalog, players, badges } = await resolveFixtureCatalog(db);
  await assertIdentityFree(db, credentials);
  // SAFETY: fixture sides are typed from TEST_DATA_CATALOG, and resolveFixtureCatalog
  // resolved every one of those or threw.
  const sideOf = (side: FixtureSide) => catalog.get(sideKey(side)) as ResolvedSide;
  // SAFETY: fixture players and badges are typed from TEST_DATA_CATALOG, and
  // resolveFixtureCatalog resolved every one of those or threw.
  const playerOf = (label: string) => players.get(label) as string;
  // SAFETY: same invariant as playerOf: every fixture badge label was resolved or the run threw.
  const badgeOf = (label: string) => badges.get(label) as string;
  const jerseysToHang: SeededJersey[] = [
    ...TEST_JERSEYS.map((jersey) => ({ ...jersey, resolved: sideOf(jersey.side) })),
    ...(input.manySeasons ? await manySeasonJerseys(db) : []),
  ];

  const accounts = [
    { id: TEST_COLLECTOR_ID, handle: TEST_COLLECTOR_HANDLE, ...credentials.collector },
    { id: TEST_PEER_ID, handle: TEST_PEER_HANDLE, ...credentials.peer },
    // Never signs in; borrows the peer's password so the run needs no further secret.
    {
      id: TEST_SECOND_PEER_ID,
      handle: TEST_SECOND_PEER_HANDLE,
      email: TEST_SECOND_PEER_EMAIL,
      password: credentials.peer.password,
    },
  ];
  const hashed = await Promise.all(
    accounts.map(async (account) => ({
      ...account,
      email: account.email.toLowerCase(),
      passwordHash: await bcrypt.hash(account.password, 12),
    })),
  );

  const staleObjectKeys = await db.transaction(async (tx) => {
    for (const account of hashed) {
      const identity = {
        email: account.email,
        passwordHash: account.passwordHash,
        name: account.handle,
        handle: account.handle,
        emailVerified: true,
        locale: "da" as const,
        appearance: "light" as const,
      };
      await tx
        .insert(user)
        .values({ id: account.id, ...identity })
        .onConflictDoUpdate({ target: user.id, set: { ...identity, updatedAt: new Date() } });
    }

    const threads = await tx
      .select({ id: conversation.id })
      .from(conversation)
      .where(
        or(
          inArray(conversation.lowerCollectorId, TEST_IDS),
          inArray(conversation.upperCollectorId, TEST_IDS),
        ),
      );
    const threadIds = threads.map((row) => row.id);
    await tx
      .delete(moderationReport)
      .where(
        or(
          inArray(moderationReport.reporterId, TEST_IDS),
          inArray(moderationReport.peerId, TEST_IDS),
          threadIds.length > 0 ? inArray(moderationReport.conversationId, threadIds) : undefined,
        ),
      );
    if (threadIds.length > 0) {
      await tx
        .delete(conversationMessage)
        .where(inArray(conversationMessage.conversationId, threadIds));
      await tx
        .delete(conversationParticipant)
        .where(inArray(conversationParticipant.conversationId, threadIds));
      await tx.delete(conversation).where(inArray(conversation.id, threadIds));
    }
    await tx
      .delete(moderationBlock)
      .where(
        or(
          inArray(moderationBlock.blockerId, TEST_IDS),
          inArray(moderationBlock.blockedId, TEST_IDS),
        ),
      );

    const jerseys = await tx
      .select({ id: userJersey.id })
      .from(userJersey)
      .where(inArray(userJersey.userId, TEST_IDS));
    const jerseyIds = jerseys.map((row) => row.id);
    let stale: string[] = [];
    await tx.delete(userJerseyFavorite).where(inArray(userJerseyFavorite.collectorId, TEST_IDS));
    await tx.delete(visionLog).where(inArray(visionLog.userId, TEST_IDS));
    await tx.delete(jerseyDraft).where(inArray(jerseyDraft.userId, TEST_IDS));
    if (jerseyIds.length > 0) {
      const photos = await tx
        .select({ objectKey: userJerseyPhoto.objectKey })
        .from(userJerseyPhoto)
        .where(inArray(userJerseyPhoto.userJerseyId, jerseyIds));
      stale = photos.flatMap((row) => variantKeys(row.objectKey));
      await tx
        .delete(userJerseyFavorite)
        .where(inArray(userJerseyFavorite.userJerseyId, jerseyIds));
      await tx.delete(visionLog).where(inArray(visionLog.userJerseyId, jerseyIds));
      await tx.delete(jerseyDraft).where(inArray(jerseyDraft.userJerseyId, jerseyIds));
      await tx.delete(userJerseyPatch).where(inArray(userJerseyPatch.userJerseyId, jerseyIds));
      await tx.delete(userJerseyPhoto).where(inArray(userJerseyPhoto.userJerseyId, jerseyIds));
      await tx.delete(userJersey).where(inArray(userJersey.id, jerseyIds));
    }
    await tx.delete(wishlistEntry).where(inArray(wishlistEntry.userId, TEST_IDS));
    await tx.delete(collectionShortcut).where(inArray(collectionShortcut.userId, TEST_IDS));
    await tx.delete(session).where(inArray(session.userId, TEST_IDS));
    await tx.delete(authEvent).where(inArray(authEvent.userId, TEST_IDS));
    // Five sign-in code requests per e-mail in 15 minutes throttle the sixth; a run of flows signs
    // in once each, so the test Collectors' own counts start from zero (KIT-284).
    await tx.delete(authThrottleHit).where(
      and(
        inArray(authThrottleHit.bucket, ["email_request", "email_failure"]),
        inArray(
          authThrottleHit.bucketKey,
          hashed.map((account) => account.email),
        ),
      ),
    );

    for (const jersey of jerseysToHang) {
      const side = jersey.resolved;
      await tx.insert(userJersey).values({
        id: jersey.id,
        userId: jersey.ownerId,
        clubId: side.clubId,
        nationalTeamId: side.nationalTeamId,
        seasonId: side.seasonId,
        playerId: jersey.player ? playerOf(jersey.player) : null,
        type: jersey.type,
        size: jersey.size,
        condition: jersey.condition,
        private: jersey.private,
        biddingEnabled: jersey.biddingEnabled,
      });
      if (jersey.patches?.length) {
        await tx
          .insert(userJerseyPatch)
          .values(
            jersey.patches.map((label) => ({ userJerseyId: jersey.id, patchId: badgeOf(label) })),
          );
      }
      await tx.insert(userJerseyPhoto).values(
        jersey.photos.map((photo) => ({
          id: photo.id,
          userJerseyId: jersey.id,
          objectKey: gridPhotoObjectKey(jersey.ownerId, jersey.id, photo.id),
          role: photo.role,
          source: "gallery" as const,
        })),
      );
    }

    // One Conversation per pair (KIT-295): the Bud, not the Conversation, carries the UserJersey
    // and its snapshot. The conversation stores its two Collectors in id order (lower, upper).
    const seededAt = Date.now();
    const createdConversations = new Set<string>();
    const bids = [{ ...TEST_UNANSWERED_BID, minutesAgo: null }, ...TEST_TWO_BIDDER_BIDS];
    for (const bid of bids) {
      const bidJersey = TEST_JERSEYS.find((jersey) => jersey.id === bid.jerseyId);
      if (!bidJersey) {
        throw new Error(`Bud ${bid.messageId} names a jersey that is not in TEST_JERSEYS`);
      }
      const bidSide = sideOf(bidJersey.side);
      if (!createdConversations.has(bid.conversationId)) {
        createdConversations.add(bid.conversationId);
        const [lowerCollectorId, upperCollectorId] =
          bid.ownerId < bid.bidderId ? [bid.ownerId, bid.bidderId] : [bid.bidderId, bid.ownerId];
        await tx.insert(conversation).values({
          id: bid.conversationId,
          lowerCollectorId,
          upperCollectorId,
        });
        await tx.insert(conversationParticipant).values([
          { conversationId: bid.conversationId, userId: bid.ownerId },
          { conversationId: bid.conversationId, userId: bid.bidderId },
        ]);
      }
      await tx.insert(conversationMessage).values({
        id: bid.messageId,
        conversationId: bid.conversationId,
        senderId: bid.bidderId,
        kind: "bid",
        bidAmountDkk: bid.amountDkk,
        bidStatus: "pending",
        userJerseyId: bidJersey.id,
        jerseyClubId: bidSide.clubId,
        jerseyNationalTeamId: bidSide.nationalTeamId,
        jerseySeasonId: bidSide.seasonId,
        jerseyType: bidJersey.type,
        jerseySize: bidJersey.size,
        // A fixed order between Buds on one jersey; the first Bud keeps the database default.
        ...(bid.minutesAgo === null
          ? {}
          : { createdAt: new Date(seededAt - bid.minutesAgo * 60_000) }),
      });
    }

    const wish = sideOf(TEST_WISHLIST_ENTRY.side);
    await tx.insert(wishlistEntry).values({
      id: TEST_WISHLIST_ENTRY.id,
      userId: TEST_COLLECTOR_ID,
      clubId: wish.clubId,
      nationalTeamId: wish.nationalTeamId,
      type: TEST_WISHLIST_ENTRY.type,
    });
    await tx.insert(collectionShortcut).values({
      id: TEST_SHORTCUT.id,
      userId: TEST_COLLECTOR_ID,
      name: TEST_SHORTCUT.name,
      clubId: sideOf(TEST_SHORTCUT.side).clubId,
    });

    const entitlements = [
      {
        userId: TEST_COLLECTOR_ID,
        source: "comp" as const,
        expires: TEST_COMP_EXPIRES,
        trialUsed: true,
      },
      // Never had Plus: the app shows this Collector what Plus does (wishlist-paywall). A spent
      // trial would read as lapsed, which shows the list instead.
      { userId: TEST_PEER_ID, source: null, expires: null, trialUsed: false },
      { userId: TEST_SECOND_PEER_ID, source: null, expires: null, trialUsed: true },
    ];
    for (const row of entitlements) {
      const state = { source: row.source, expires: row.expires, trialUsed: row.trialUsed };
      await tx
        .insert(entitlement)
        .values({ userId: row.userId, ...state })
        .onConflictDoUpdate({
          target: entitlement.userId,
          set: { ...state, updatedAt: new Date() },
        });
    }
    return stale;
  });

  for (const key of staleObjectKeys) {
    await objectStore.deleteObject(key);
  }
  for (const jersey of jerseysToHang) {
    for (const photo of jersey.photos) {
      const bytes = await renderFixturePhoto(jersey.colour, photo.role === "back");
      const sourceObjectKey = gridPhotoObjectKey(jersey.ownerId, jersey.id, photo.id);
      await objectStore.putObject(sourceObjectKey, bytes);
      await writeStripAndLightboxVariants(
        objectStore,
        {
          userId: jersey.ownerId,
          jerseyId: jersey.id,
          photoId: photo.id,
          role: photo.role,
          sourceObjectKey,
        },
        bytes,
      );
    }
  }
  setFixedVisionCase(vision);
}
