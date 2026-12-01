import type { CollectionPhotoVariantQuery } from "@kit/api-contract";
import {
  COLLECTION_SHOWCASE_JERSEY_CAP,
  type CollectionConversationDetail,
  type CollectionConversationLatest,
  type CollectionConversationMessage,
  type CollectionConversationPeer,
  type CollectionConversations,
  type CollectionDiscoverCatalogDrill,
  type CollectionDiscoverHome,
  type CollectionDiscoverJerseys,
  type CollectionDiscoverTypeahead,
  type CollectionDiscoverTypeaheadKit,
  type CollectionDiscoverTypeaheadPlayer,
  type CollectionExportFormat,
  type CollectionFavorites,
  type CollectionJersey,
  type CollectionJerseys,
  type CollectionJerseyUpdateResponse,
  type CollectionPeerJersey,
  type CollectionPeerJerseys,
  type CollectionRespondBidResponse,
  type CollectionSavePhoto,
  type CollectionSaveResponse,
  type CollectionSendBidResponse,
  type CollectionSendMessageRequest,
  type CollectionSendMessageResponse,
  type CollectionShowcaseJerseys,
  collectionAddFavoriteRequestSchema,
  collectionBiddingPatchSchema,
  collectionConversationDetailSchema,
  collectionConversationPeerSchema,
  collectionConversationsSchema,
  collectionDeleteBatchSchema,
  collectionDiscoverCatalogDrillSchema,
  collectionDiscoverHomeSchema,
  collectionDiscoverJerseysSchema,
  collectionDiscoverTypeaheadSchema,
  collectionFavoritesSchema,
  collectionJerseysSchema,
  collectionJerseyUpdateSchema,
  collectionPeerJerseySchema,
  collectionPeerJerseysSchema,
  collectionPhotoOriginalUploadSchema,
  collectionPrivatePatchSchema,
  collectionRespondBidRequestSchema,
  collectionRespondBidResponseSchema,
  collectionSavePhotoSchema,
  collectionSaveRequestSchema,
  collectionSaveResponseSchema,
  collectionSendBidRequestSchema,
  collectionSendBidResponseSchema,
  collectionSendMessageRequestSchema,
  collectionSendMessageResponseSchema,
  collectionShowcaseJerseysSchema,
  collectionStoryPatchSchema,
  collectionVisibilityPatchSchema,
  jerseyVisibilityColumns,
  jerseyVisibilityFromColumns,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import {
  catalogLabel,
  catalogMark,
  club,
  conversation,
  conversationMessage,
  conversationParticipant,
  jerseyDraft,
  kit,
  nationalTeam,
  patch,
  player,
  playerClubSeason,
  playerNationalTeamSeason,
  season,
  user,
  userJersey,
  userJerseyFavorite,
  userJerseyPatch,
  userJerseyPhoto,
} from "@kit/db";
import type { JerseySize, KitType, LabelLocale } from "@kit/domain";
import {
  COLLECTOR_MARK_ENTITY_TYPES,
  isCollectorMarkEntityType,
  KIT_TYPE_LABELS_DA,
  maxOriginalPhotoBytesForRole,
  maxSavePhotoBytesForRole,
  photoObjectKeysForDeletion,
  photoPrefixFromStoredObjectKey,
  validateJerseyPhotos,
} from "@kit/domain";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { and, asc, count, desc, eq, inArray, ne, notInArray, or, sql } from "drizzle-orm";
import sharp from "sharp";
import { BillingService } from "../billing/billing.service.js";
import { requireBetterAuthUrl } from "../config/better-auth-env.js";
import { DB } from "../db/db.module.js";
import { MatchQueueService } from "../match/match-queue.service.js";
import { ModerationService } from "../moderation/moderation.service.js";
import { MessageMailService } from "../notify/message-mail.service.js";
import { NotifyService } from "../notify/notify.service.js";
import { PushGate } from "../notify/push/push-gate.service.js";
import { VisionService } from "../vision/vision.service.js";
import { VisionQueueService } from "../vision/vision-queue.service.js";
import {
  assertSeasonLinkedToSide,
  discoverJerseySideFromLabels,
  resolveCatalogJerseySide,
  uniqueNonNullIds,
} from "./catalog-side.js";
import { collectionCsv, collectionPdf } from "./collection-export.js";
import { CollectionShortcutsService } from "./collection-shortcuts.service.js";
import { collectorImageContentType } from "./image-content-type.js";
import { createMemoryObjectStore, type ObjectStoreAdapter } from "./object-store.js";
import { PhotoDerivativeQueueService } from "./photo-derivative-queue.service.js";
import { derivativeKeysForPhoto, storeGpsStrippedOriginal } from "./photo-derivatives.js";
import { gridObjectKeyForNewPhoto, resolveStoredPhotoBytes } from "./photo-variant-resolve.js";
import { createR2ObjectStore } from "./r2-object-store.js";
import { recentlySeenJerseyIds, rememberSeenJersey } from "./recently-seen.js";
import { type DeclinedBud, declineOtherPendingBudsOnUserJersey } from "./user-jersey-buds.js";
import { deleteUserJerseyRows } from "./user-jersey-delete.js";

export const OBJECT_STORE = Symbol("OBJECT_STORE");

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function canonicalCollectorPair(leftId: string, rightId: string): [string, string] {
  return leftId < rightId ? [leftId, rightId] : [rightId, leftId];
}

type UnansweredBidSummary = {
  count: number;
  latestAt: string;
  bidderInitials: string[];
  conversationId: string | null;
};

type MessageJerseySnapshotRow = {
  userJerseyId: string | null;
  jerseyClubId: string | null;
  jerseyNationalTeamId: string | null;
  jerseySeasonLabel: string | null;
  jerseyType: KitType | null;
  jerseySize: JerseySize | null;
};

/** The jersey of a Bud, as the row or the Bud's snapshot of it says. */
type BidMailJersey = {
  id: string;
  clubId: string | null;
  nationalTeamId: string | null;
  seasonId: string | null;
  type: KitType | null;
};

/** What a card shows of a UserJersey that is still there and not private. */
type MessageJerseyLive = { thumbUrl: string | null; openForBid: boolean };

/**
 * The UserJersey of a message, read from its snapshot so it outlives the UserJersey.
 * `live` holds only UserJerseys that exist and are not private; any other is shown as gone.
 */
function messageJerseyFromSnapshot(
  row: MessageJerseySnapshotRow,
  clubLabels: Map<string, string>,
  nationalTeamLabels: Map<string, string>,
  live: Map<string, MessageJerseyLive>,
): CollectionConversationMessage["jersey"] {
  if (!row.jerseySeasonLabel || !row.jerseyType || !row.jerseySize) {
    return undefined;
  }

  const side = discoverJerseySideFromLabels(
    { clubId: row.jerseyClubId, nationalTeamId: row.jerseyNationalTeamId },
    clubLabels,
    nationalTeamLabels,
  );
  if (!side) {
    return undefined;
  }

  const liveJersey = row.userJerseyId ? live.get(row.userJerseyId) : undefined;

  return {
    userJerseyId: liveJersey ? row.userJerseyId : null,
    thumbUrl: liveJersey?.thumbUrl ?? null,
    openForBid: liveJersey?.openForBid ?? false,
    clubLabel: side.clubLabel,
    seasonLabel: row.jerseySeasonLabel,
    type: row.jerseyType,
    size: row.jerseySize,
  };
}

function typeaheadTextMatches(parts: Array<string | undefined>, query: string): boolean {
  const lowered = query.toLowerCase();
  return parts.some((part) => part?.toLowerCase().includes(lowered));
}

function handleInitial(handle: string): string {
  const trimmed = handle.trim();
  if (!trimmed) {
    return "?";
  }
  return trimmed.charAt(0).toUpperCase();
}

type LatestMessageRow = {
  senderId: string;
  kind: "text" | "image" | "bid" | "system";
  body: string | null;
  bidAmountDkk: number | null;
  bidStatus: "pending" | "accepted" | "declined" | null;
  systemReason: "bid_accepted" | "jersey_gone" | null;
};

/**
 * The latest event of a Conversation as the fields a row renders. `role` is the viewer's side of
 * a Bud. A system message is sent by the owner of the UserJersey and says how a Bud ended, so it
 * reads as that Bud: accepted, or declined because its UserJersey is gone.
 */
function conversationLatestEvent(
  latest: LatestMessageRow | undefined,
  viewerId: string,
): CollectionConversationLatest {
  if (latest?.kind === "bid" && latest.bidAmountDkk && latest.bidStatus) {
    return {
      kind: "bid",
      amountDkk: latest.bidAmountDkk,
      status: latest.bidStatus,
      role: latest.senderId === viewerId ? "outgoing" : "incoming",
    };
  }
  if (latest?.kind === "system" && latest.bidAmountDkk && latest.systemReason) {
    return {
      kind: "bid",
      amountDkk: latest.bidAmountDkk,
      status: latest.systemReason === "bid_accepted" ? "accepted" : "declined",
      role: latest.senderId === viewerId ? "incoming" : "outgoing",
    };
  }
  if (latest?.kind === "image") {
    return { kind: "image" };
  }
  return { kind: "text", text: latest?.body ?? "" };
}

function hasR2Config(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_BUCKET &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY,
  );
}

function decodeBase64Photo(contentBase64: string, maxBytes?: number): Uint8Array {
  const commaIndex = contentBase64.indexOf(",");
  const normalized = commaIndex >= 0 ? contentBase64.slice(commaIndex + 1) : contentBase64;
  const bytes = Buffer.from(normalized, "base64");
  if (bytes.length === 0) {
    throw new BadRequestException("Photo bytes are empty");
  }
  if (maxBytes !== undefined && bytes.length > maxBytes) {
    throw new BadRequestException("Photo exceeds the maximum upload size");
  }
  if (!collectorImageContentType(bytes)) {
    throw new BadRequestException("Photo is not a JPEG, PNG, WebP or HEIC image");
  }
  return Uint8Array.from(bytes);
}

@Injectable()
export class CollectionService {
  private readonly logger = new Logger(CollectionService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(OBJECT_STORE) private readonly objectStore: ObjectStoreAdapter,
    private readonly visionQueueService: VisionQueueService,
    private readonly visionService: VisionService,
    private readonly billingService: BillingService,
    private readonly matchQueueService: MatchQueueService,
    private readonly shortcutsService: CollectionShortcutsService,
    private readonly moderationService: ModerationService,
    private readonly photoDerivativeQueueService: PhotoDerivativeQueueService,
    private readonly notifyService: NotifyService,
    private readonly pushGate: PushGate,
    private readonly messageMail: MessageMailService,
  ) {}

  static objectStoreFactory(): ObjectStoreAdapter {
    if (hasR2Config()) {
      return createR2ObjectStore();
    }
    return createMemoryObjectStore();
  }

  async listJerseys(
    userId: string,
    locale: LabelLocale = "da",
    shortcutId?: string,
  ): Promise<CollectionJerseys> {
    let filterConditions = [eq(userJersey.userId, userId)];

    if (shortcutId) {
      const facets = await this.shortcutsService.getShortcutFacetsForFilter(userId, shortcutId);
      filterConditions = this.shortcutsService.buildJerseyFilterConditions(userId, facets);
    }

    const rows = await this.db
      .select({
        id: userJersey.id,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        countryId: sql<string>`coalesce(${club.countryId}, ${nationalTeam.countryId})`,
        leagueId: season.leagueId,
        catalogKitId: userJersey.catalogKitId,
        playerId: userJersey.playerId,
        type: userJersey.type,
        size: userJersey.size,
        condition: userJersey.condition,
        seasonLabel: season.label,
        biddingEnabled: userJersey.biddingEnabled,
        private: userJersey.private,
        signed: userJersey.signed,
        notes: userJersey.notes,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .leftJoin(club, eq(userJersey.clubId, club.id))
      .leftJoin(nationalTeam, eq(userJersey.nationalTeamId, nationalTeam.id))
      .where(and(...filterConditions))
      .orderBy(desc(userJersey.createdAt));

    if (rows.length === 0) {
      return collectionJerseysSchema.parse({ jerseys: [] });
    }

    const clubIds = uniqueNonNullIds(rows.map((row) => row.clubId));
    const nationalTeamIds = uniqueNonNullIds(rows.map((row) => row.nationalTeamId));
    const countryIds = [...new Set(rows.map((row) => row.countryId))];
    const leagueIds = [
      ...new Set(
        rows.map((row) => row.leagueId).filter((leagueId): leagueId is string => leagueId !== null),
      ),
    ];
    const jerseyIds = rows.map((row) => row.id);
    const squadScopes = rows.map((row) =>
      row.clubId
        ? { kind: "club" as const, clubId: row.clubId, seasonId: row.seasonId }
        : {
            kind: "national_team" as const,
            nationalTeamId: row.nationalTeamId!,
            seasonId: row.seasonId,
          },
    );

    const [
      clubLabels,
      nationalTeamLabels,
      countryLabels,
      leagueLabels,
      photosByJersey,
      squadPlayersByScope,
      playerFieldsByJersey,
      patchesByJersey,
      unansweredBidSummaries,
      markUrls,
    ] = await Promise.all([
      this.resolveEntityLabels("club", clubIds, locale),
      this.resolveEntityLabels("national_team", nationalTeamIds, locale),
      this.resolveEntityLabels("country", countryIds, locale),
      this.resolveEntityLabels("league", leagueIds, locale),
      this.loadPhotosForJerseys(jerseyIds),
      this.loadSquadPlayersForScopes(squadScopes, locale),
      this.loadPlayerFieldsForJerseys(rows, locale),
      this.loadPatchesForJerseys(jerseyIds, locale),
      this.loadUnansweredBidSummaries(userId, jerseyIds),
      this.loadCollectorMarkUrls([...clubIds, ...nationalTeamIds]),
    ]);

    const jerseys: CollectionJersey[] = [];
    for (const row of rows) {
      const photos = photosByJersey.get(row.id);
      if (!photos || photos.length === 0) {
        // KIT-379: one photo-less UserJersey (legacy data) must not take down the whole Samling list.
        this.logger.warn(`Skipping UserJersey ${row.id} in own list: no photo rows`);
        continue;
      }

      const bidSummary = unansweredBidSummaries.get(row.id);
      const clubLabel = row.clubId ? (clubLabels.get(row.clubId) ?? null) : null;
      const nationalTeamLabel = row.nationalTeamId
        ? (nationalTeamLabels.get(row.nationalTeamId) ?? null)
        : null;
      // KIT-384: same class as the photo skip above; one missing label row must not 404 the whole list.
      const missingLabel =
        row.clubId && !clubLabel
          ? "club"
          : row.nationalTeamId && !nationalTeamLabel
            ? "national team"
            : null;
      if (missingLabel) {
        this.logger.warn(
          `Skipping UserJersey ${row.id} in own list: ${missingLabel} label missing`,
        );
        continue;
      }

      const countryLabel = countryLabels.get(row.countryId);
      if (!countryLabel) {
        this.logger.warn(`Skipping UserJersey ${row.id} in own list: country label missing`);
        continue;
      }

      const leagueId = row.leagueId;
      const leagueLabel = leagueId ? (leagueLabels.get(leagueId) ?? null) : null;
      if (leagueId && !leagueLabel) {
        this.logger.warn(`Skipping UserJersey ${row.id} in own list: league label missing`);
        continue;
      }

      const playerFields = playerFieldsByJersey.get(row.id);
      const markUrl = markUrls.get(row.clubId ?? row.nationalTeamId!);

      jerseys.push({
        id: row.id,
        clubId: row.clubId,
        nationalTeamId: row.nationalTeamId,
        seasonId: row.seasonId,
        countryId: row.countryId,
        leagueId,
        catalogKitId: row.catalogKitId,
        type: row.type,
        size: row.size,
        condition: row.condition,
        countryLabel,
        leagueLabel,
        clubLabel,
        nationalTeamLabel,
        seasonLabel: row.seasonLabel,
        squadPlayers:
          squadPlayersByScope.get(
            row.clubId
              ? `club:${row.clubId}:${row.seasonId}`
              : `nt:${row.nationalTeamId}:${row.seasonId}`,
          ) ?? [],
        playerId: row.playerId ?? null,
        playerLabel: playerFields?.label ?? null,
        playerNumber: playerFields?.number ?? null,
        patches: patchesByJersey.get(row.id) ?? [],
        photos,
        biddingEnabled: row.biddingEnabled,
        private: row.private,
        visibility: jerseyVisibilityFromColumns(row),
        signed: row.signed,
        notes: row.notes,
        ...(markUrl ? { markUrl } : {}),
        unansweredBidCount: bidSummary?.count ?? 0,
        ...(bidSummary
          ? {
              unansweredBidLatestAt: bidSummary.latestAt,
              unansweredBidderInitials: bidSummary.bidderInitials,
              unansweredBidConversationId: bidSummary.conversationId,
            }
          : {}),
      });
    }

    return collectionJerseysSchema.parse({ jerseys });
  }

  /** Mark URL per Club or NationalTeam id, for the marks a Collector may see (ADR-0068). */
  private async loadCollectorMarkUrls(sideIds: string[]): Promise<Map<string, string>> {
    if (sideIds.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({ entityType: catalogMark.entityType, entityId: catalogMark.entityId })
      .from(catalogMark)
      .where(
        and(
          inArray(catalogMark.entityType, [...COLLECTOR_MARK_ENTITY_TYPES]),
          inArray(catalogMark.entityId, sideIds),
          eq(catalogMark.visibility, "public"),
        ),
      );
    return new Map(
      rows.map((row) => [row.entityId, `/v1/collection/marks/${row.entityType}/${row.entityId}`]),
    );
  }

  async getCollectorMarkBytes(
    entityType: string,
    entityId: string,
  ): Promise<{ bytes: Uint8Array; contentType: string }> {
    const notFound = () => new NotFoundException("Catalog mark not found");
    if (!isCollectorMarkEntityType(entityType) || !UUID_PATTERN.test(entityId)) {
      throw notFound();
    }
    const [row] = await this.db
      .select({ objectKey: catalogMark.objectKey })
      .from(catalogMark)
      .where(
        and(
          eq(catalogMark.entityType, entityType),
          eq(catalogMark.entityId, entityId),
          eq(catalogMark.visibility, "public"),
        ),
      )
      .limit(1);
    const bytes = row ? await this.objectStore.getObject(row.objectKey) : undefined;
    const contentType = bytes ? collectorImageContentType(bytes) : undefined;
    if (!bytes || !contentType) {
      throw notFound();
    }
    return { bytes, contentType };
  }

  /**
   * The Indbakke response: incoming pending Buds (`waiting`) and one row per Collector
   * (`conversations`) in one read. Blocked peers and hidden Conversations leave both lists.
   */
  async listConversations(
    userId: string,
    locale: LabelLocale = "da",
  ): Promise<CollectionConversations> {
    const participantRows = await this.db
      .select({
        conversationId: conversationParticipant.conversationId,
        lastReadAt: conversationParticipant.lastReadAt,
      })
      .from(conversationParticipant)
      .where(
        and(
          eq(conversationParticipant.userId, userId),
          sql`${conversationParticipant.hiddenAt} IS NULL`,
        ),
      );

    if (participantRows.length === 0) {
      return collectionConversationsSchema.parse({
        waiting: [],
        conversations: [],
        unreadCount: 0,
      });
    }

    const conversationIds = participantRows.map((row) => row.conversationId);
    const lastReadByConversation = new Map(
      participantRows.map((row) => [row.conversationId, row.lastReadAt]),
    );

    const conversationRows = await this.db
      .select({
        id: conversation.id,
        lowerCollectorId: conversation.lowerCollectorId,
        upperCollectorId: conversation.upperCollectorId,
        updatedAt: conversation.updatedAt,
      })
      .from(conversation)
      .where(inArray(conversation.id, conversationIds))
      .orderBy(desc(conversation.updatedAt));

    const blockedPeerIds = await this.moderationService.getBlockedPeerIds(userId);
    const visibleConversationRows = conversationRows.filter((row) => {
      const peerId = row.lowerCollectorId === userId ? row.upperCollectorId : row.lowerCollectorId;
      return !blockedPeerIds.has(peerId);
    });

    if (visibleConversationRows.length === 0) {
      return collectionConversationsSchema.parse({
        waiting: [],
        conversations: [],
        unreadCount: 0,
      });
    }

    const peerIds = visibleConversationRows.map((row) =>
      row.lowerCollectorId === userId ? row.upperCollectorId : row.lowerCollectorId,
    );
    const uniquePeerIds = [...new Set(peerIds)];

    const peerRows = await this.db
      .select({ id: user.id, handle: user.handle, avatarObjectKey: user.avatarObjectKey })
      .from(user)
      .where(inArray(user.id, uniquePeerIds));

    const peerById = new Map(peerRows.map((row) => [row.id, row]));

    const visibleConversationIds = visibleConversationRows.map((row) => row.id);

    const latestMessages = await this.db
      .select({
        conversationId: conversationMessage.conversationId,
        senderId: conversationMessage.senderId,
        kind: conversationMessage.kind,
        body: conversationMessage.body,
        bidAmountDkk: conversationMessage.bidAmountDkk,
        bidStatus: conversationMessage.bidStatus,
        systemReason: conversationMessage.systemReason,
        createdAt: conversationMessage.createdAt,
      })
      .from(conversationMessage)
      .where(inArray(conversationMessage.conversationId, visibleConversationIds))
      .orderBy(desc(conversationMessage.createdAt));

    const latestByConversation = new Map<string, (typeof latestMessages)[number]>();
    for (const message of latestMessages) {
      if (!latestByConversation.has(message.conversationId)) {
        latestByConversation.set(message.conversationId, message);
      }
    }

    const conversations = visibleConversationRows.map((row) => {
      const peerId = row.lowerCollectorId === userId ? row.upperCollectorId : row.lowerCollectorId;
      const peer = peerById.get(peerId);
      if (!peer) {
        throw new NotFoundException(`Peer handle missing for conversation ${row.id}`);
      }

      const latest = latestByConversation.get(row.id);
      const lastReadAt = lastReadByConversation.get(row.id);
      const unread =
        latest !== undefined &&
        latest.senderId !== userId &&
        (!lastReadAt || latest.createdAt > lastReadAt);

      return {
        id: row.id,
        peerHandle: peer.handle,
        peerInitial: handleInitial(peer.handle),
        peerAvatarUrl: peer.avatarObjectKey ? `/v1/identity/peers/${peerId}/avatar` : null,
        latest: conversationLatestEvent(latest, userId),
        updatedAt: (latest?.createdAt ?? row.updatedAt).toISOString(),
        unread,
      };
    });

    const unreadCount = conversations.filter((item) => item.unread).length;
    const waiting = await this.listWaitingBids(userId, visibleConversationIds, peerById, locale);

    return collectionConversationsSchema.parse({ waiting, conversations, unreadCount });
  }

  /** Incoming pending Buds of the given Conversations, newest first, each with its own jersey. */
  private async listWaitingBids(
    userId: string,
    conversationIds: string[],
    peerById: Map<string, { handle: string }>,
    locale: LabelLocale,
  ): Promise<CollectionConversations["waiting"]> {
    const bidRows = await this.db
      .select({
        id: conversationMessage.id,
        conversationId: conversationMessage.conversationId,
        senderId: conversationMessage.senderId,
        userJerseyId: conversationMessage.userJerseyId,
        bidAmountDkk: conversationMessage.bidAmountDkk,
        createdAt: conversationMessage.createdAt,
        clubId: conversationMessage.jerseyClubId,
        nationalTeamId: conversationMessage.jerseyNationalTeamId,
        type: conversationMessage.jerseyType,
        seasonLabel: season.label,
      })
      .from(conversationMessage)
      .innerJoin(season, eq(conversationMessage.jerseySeasonId, season.id))
      .where(
        and(
          inArray(conversationMessage.conversationId, conversationIds),
          eq(conversationMessage.kind, "bid"),
          eq(conversationMessage.bidStatus, "pending"),
          ne(conversationMessage.senderId, userId),
        ),
      )
      .orderBy(desc(conversationMessage.createdAt));

    if (bidRows.length === 0) {
      return [];
    }

    const clubIds = uniqueNonNullIds(bidRows.map((row) => row.clubId));
    const nationalTeamIds = uniqueNonNullIds(bidRows.map((row) => row.nationalTeamId));
    const [clubLabels, nationalTeamLabels, photosByJersey] = await Promise.all([
      this.resolveEntityLabels("club", clubIds, locale),
      this.resolveEntityLabels("national_team", nationalTeamIds, locale),
      this.loadPhotosForJerseys(uniqueNonNullIds(bidRows.map((row) => row.userJerseyId))),
    ]);

    return bidRows.map((row) => {
      if (!row.bidAmountDkk || !row.type) {
        throw new NotFoundException("Bid message missing amount or jersey");
      }

      const side = discoverJerseySideFromLabels(row, clubLabels, nationalTeamLabels);
      if (!side) {
        throw new NotFoundException("Club label missing for waiting Bud");
      }

      // A Bud is waiting in a Conversation the viewer shares with its sender, so the sender is the peer.
      const bidderHandle = peerById.get(row.senderId)?.handle;
      if (!bidderHandle) {
        throw new NotFoundException("Bidder handle missing for waiting Bud");
      }

      return {
        messageId: row.id,
        conversationId: row.conversationId,
        userJerseyId: row.userJerseyId,
        bidderHandle,
        amountDkk: row.bidAmountDkk,
        createdAt: row.createdAt.toISOString(),
        jersey: {
          clubLabel: side.clubLabel,
          seasonLabel: row.seasonLabel,
          type: KIT_TYPE_LABELS_DA[row.type],
        },
        thumbUrl: row.userJerseyId
          ? (photosByJersey.get(row.userJerseyId)?.[0]?.photoUrl ?? null)
          : null,
      };
    });
  }

  async getConversationDetail(
    userId: string,
    conversationId: string,
    locale: LabelLocale = "da",
  ): Promise<CollectionConversationDetail> {
    await this.assertConversationParticipant(userId, conversationId);

    const [conversationRow] = await this.db
      .select({
        id: conversation.id,
        lowerCollectorId: conversation.lowerCollectorId,
        upperCollectorId: conversation.upperCollectorId,
      })
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .limit(1);

    if (!conversationRow) {
      throw new NotFoundException("Conversation not found");
    }

    const peerId =
      conversationRow.lowerCollectorId === userId
        ? conversationRow.upperCollectorId
        : conversationRow.lowerCollectorId;

    if (await this.moderationService.isBlocked(userId, peerId)) {
      throw new NotFoundException("Conversation not found");
    }

    const [peerRow] = await this.db
      .select({ handle: user.handle })
      .from(user)
      .where(eq(user.id, peerId))
      .limit(1);

    if (!peerRow) {
      throw new NotFoundException("Peer handle missing");
    }

    const messageRows = await this.db
      .select({
        id: conversationMessage.id,
        senderId: conversationMessage.senderId,
        kind: conversationMessage.kind,
        body: conversationMessage.body,
        imageObjectKey: conversationMessage.imageObjectKey,
        replyToMessageId: conversationMessage.replyToMessageId,
        bidAmountDkk: conversationMessage.bidAmountDkk,
        bidStatus: conversationMessage.bidStatus,
        systemReason: conversationMessage.systemReason,
        createdAt: conversationMessage.createdAt,
        userJerseyId: conversationMessage.userJerseyId,
        jerseyClubId: conversationMessage.jerseyClubId,
        jerseyNationalTeamId: conversationMessage.jerseyNationalTeamId,
        jerseySeasonLabel: season.label,
        jerseyType: conversationMessage.jerseyType,
        jerseySize: conversationMessage.jerseySize,
      })
      .from(conversationMessage)
      .leftJoin(season, eq(conversationMessage.jerseySeasonId, season.id))
      .where(eq(conversationMessage.conversationId, conversationId))
      .orderBy(asc(conversationMessage.createdAt));

    const { clubLabels, nationalTeamLabels } = await this.loadSideLabels(
      messageRows.map((row) => ({
        clubId: row.jerseyClubId,
        nationalTeamId: row.jerseyNationalTeamId,
      })),
      locale,
    );

    const liveJerseys = await this.loadMessageJerseysLive(
      uniqueNonNullIds(messageRows.map((row) => row.userJerseyId)),
    );

    const replyIds = messageRows
      .map((row) => row.replyToMessageId)
      .filter((id): id is string => Boolean(id));
    const replyBodies =
      replyIds.length === 0
        ? new Map<string, string>()
        : new Map(
            (
              await this.db
                .select({ id: conversationMessage.id, body: conversationMessage.body })
                .from(conversationMessage)
                .where(inArray(conversationMessage.id, replyIds))
            )
              .filter((row) => Boolean(row.body))
              .map((row) => [row.id, row.body!] as const),
          );

    const messages = messageRows.map((row) => {
      const role = row.senderId === userId ? ("outgoing" as const) : ("incoming" as const);
      const replyText = row.replyToMessageId ? replyBodies.get(row.replyToMessageId) : undefined;

      return {
        id: row.id,
        kind: row.kind,
        role,
        text: row.body ?? undefined,
        imageUrl:
          row.kind === "image" && row.imageObjectKey
            ? `/v1/collection/conversations/${conversationId}/messages/${row.id}/photo`
            : undefined,
        bidAmountDkk: row.bidAmountDkk ?? undefined,
        bidStatus: row.bidStatus ?? undefined,
        systemReason: row.systemReason ?? undefined,
        createdAt: row.createdAt.toISOString(),
        replyTo:
          row.replyToMessageId && replyText
            ? { id: row.replyToMessageId, text: replyText }
            : undefined,
        jersey: messageJerseyFromSnapshot(row, clubLabels, nationalTeamLabels, liveJerseys),
      };
    });

    await this.db
      .update(conversationParticipant)
      .set({ lastReadAt: new Date() })
      .where(
        and(
          eq(conversationParticipant.conversationId, conversationId),
          eq(conversationParticipant.userId, userId),
        ),
      );
    await this.messageMail.conversationOpened(conversationId, userId);

    return collectionConversationDetailSchema.parse({
      id: conversationId,
      peerHandle: peerRow.handle,
      messages,
    });
  }

  async sendConversationMessage(
    userId: string,
    conversationId: string,
    rawBody: unknown,
  ): Promise<CollectionSendMessageResponse> {
    await this.assertConversationParticipant(userId, conversationId);
    const peerId = await this.assertConversationNotBlocked(userId, conversationId);
    const body = collectionSendMessageRequestSchema.parse(rawBody);

    const jerseyColumns = await this.resolveMessageJersey(peerId, body.userJerseyId);
    if (body.replyToMessageId) {
      await this.assertReplyTarget(conversationId, body.replyToMessageId);
    }

    return this.insertConversationMessage(userId, conversationId, body, jerseyColumns);
  }

  /**
   * Posts a message to a peer by Collector id, finding or creating the pair's Conversation in the same
   * request. Every refusal happens before anything is created.
   */
  async sendPeerMessage(
    userId: string,
    peerId: string,
    rawBody: unknown,
  ): Promise<CollectionSendMessageResponse> {
    const body = collectionSendMessageRequestSchema.parse(rawBody);

    if (peerId === userId) {
      throw new ForbiddenException("Cannot message yourself");
    }
    await this.assertPeerExists(peerId);
    if (await this.moderationService.isBlocked(userId, peerId)) {
      throw new ForbiddenException("Cannot start a conversation with this collector");
    }

    const jerseyColumns = await this.resolveMessageJersey(peerId, body.userJerseyId);
    if (body.contentBase64) {
      decodeBase64Photo(body.contentBase64);
    }
    if (body.replyToMessageId) {
      const existingId = await this.findPairConversationId(userId, peerId);
      if (!existingId) {
        throw new BadRequestException("Reply target message not found in conversation");
      }
      await this.assertReplyTarget(existingId, body.replyToMessageId);
    }

    const conversationId = await this.findOrCreatePairConversation(userId, peerId);
    return this.insertConversationMessage(userId, conversationId, body, jerseyColumns);
  }

  private async assertReplyTarget(conversationId: string, replyToMessageId: string) {
    const [replyRow] = await this.db
      .select({ id: conversationMessage.id })
      .from(conversationMessage)
      .where(
        and(
          eq(conversationMessage.id, replyToMessageId),
          eq(conversationMessage.conversationId, conversationId),
        ),
      )
      .limit(1);

    if (!replyRow) {
      throw new BadRequestException("Reply target message not found in conversation");
    }
  }

  /**
   * The snapshot columns of the UserJersey a message is about, so a card still reads after the jersey is
   * gone. It must be the peer's and not private; nothing is written here.
   */
  private async resolveMessageJersey(
    peerId: string,
    userJerseyId: string | undefined,
  ): Promise<{
    userJerseyId?: string;
    jerseyClubId?: string | null;
    jerseyNationalTeamId?: string | null;
    jerseySeasonId?: string;
    jerseyType?: KitType;
    jerseySize?: JerseySize;
  }> {
    if (!userJerseyId) {
      return {};
    }

    const [jerseyRow] = await this.db
      .select({
        id: userJersey.id,
        ownerId: userJersey.userId,
        private: userJersey.private,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        size: userJersey.size,
      })
      .from(userJersey)
      .where(eq(userJersey.id, userJerseyId))
      .limit(1);

    if (!jerseyRow || jerseyRow.ownerId !== peerId || jerseyRow.private) {
      throw new BadRequestException("UserJersey is not available to message about");
    }

    return {
      userJerseyId: jerseyRow.id,
      jerseyClubId: jerseyRow.clubId,
      jerseyNationalTeamId: jerseyRow.nationalTeamId,
      jerseySeasonId: jerseyRow.seasonId,
      jerseyType: jerseyRow.type,
      jerseySize: jerseyRow.size,
    };
  }

  /** The one message insert of an ordinary message (text or image, optional reply and UserJersey). */
  private async insertConversationMessage(
    userId: string,
    conversationId: string,
    body: CollectionSendMessageRequest,
    jerseyColumns: Awaited<ReturnType<CollectionService["resolveMessageJersey"]>>,
  ): Promise<CollectionSendMessageResponse> {
    const hasText = Boolean(body.text?.trim());
    const hasImage = Boolean(body.contentBase64);
    const kind = hasImage ? "image" : "text";

    let imageObjectKey: string | undefined;
    let presetMessageId: string | undefined;
    if (hasImage) {
      const bytes = decodeBase64Photo(body.contentBase64!);
      presetMessageId = crypto.randomUUID();
      imageObjectKey = `conversation/${conversationId}/${presetMessageId}.jpg`;
      await this.objectStore.putObject(imageObjectKey, bytes);

      const exists = await this.objectStore.objectExists(imageObjectKey);
      if (!exists) {
        throw new BadRequestException(`Object store missing key after put: ${imageObjectKey}`);
      }
    }

    const [insertedMessage] = await this.db
      .insert(conversationMessage)
      .values({
        ...(presetMessageId ? { id: presetMessageId } : {}),
        conversationId,
        senderId: userId,
        kind,
        body: hasText ? body.text?.trim() : null,
        imageObjectKey: imageObjectKey ?? null,
        replyToMessageId: body.replyToMessageId ?? null,
        ...jerseyColumns,
      })
      .returning({ id: conversationMessage.id });

    if (!insertedMessage) {
      throw new BadRequestException("Could not create message");
    }

    await this.touchConversation(this.db, conversationId);
    await this.notifyPeerOfMessage(userId, conversationId, insertedMessage.id);

    return collectionSendMessageResponseSchema.parse({
      conversationId,
      messageId: insertedMessage.id,
    });
  }

  /** A new ordinary message, to the other Collector of the Conversation: push now, mail 08 later. */
  private async notifyPeerOfMessage(senderId: string, conversationId: string, messageId: string) {
    await this.afterCommit(async () => {
      const [[pair], sender] = await Promise.all([
        this.db
          .select({
            lower: conversation.lowerCollectorId,
            upper: conversation.upperCollectorId,
          })
          .from(conversation)
          .where(eq(conversation.id, conversationId))
          .limit(1),
        this.loadMailPerson(senderId),
      ]);
      const recipientId = pair?.lower === senderId ? pair.upper : pair?.lower;
      if (!recipientId || !sender) {
        return;
      }
      await this.messageMail.messageArrived({ conversationId, recipientId, messageId });
      await this.pushGate.send({
        kind: "message-new",
        recipientId,
        actorId: senderId,
        actorHandle: sender.handle,
        conversationId,
        messageId,
      });
    });
  }

  /**
   * The Conversation of a pair, created with both participants when it does not exist yet. Two first
   * messages of a pair can arrive at once: the pair index keeps one Conversation.
   */
  private async findOrCreatePairConversation(userId: string, peerId: string): Promise<string> {
    const [lowerCollectorId, upperCollectorId] = canonicalCollectorPair(userId, peerId);

    const [insertedConversation] = await this.db
      .insert(conversation)
      .values({ lowerCollectorId, upperCollectorId })
      .onConflictDoNothing({
        target: [conversation.lowerCollectorId, conversation.upperCollectorId],
      })
      .returning({ id: conversation.id });

    if (insertedConversation) {
      const conversationId = insertedConversation.id;

      await this.db.insert(conversationParticipant).values([
        { conversationId, userId: peerId },
        { conversationId, userId },
      ]);
      return conversationId;
    }

    const existingId = await this.findPairConversationId(userId, peerId);
    if (!existingId) {
      throw new BadRequestException("Could not create conversation");
    }
    return existingId;
  }

  private async findPairConversationId(userId: string, peerId: string): Promise<string | null> {
    const [lowerCollectorId, upperCollectorId] = canonicalCollectorPair(userId, peerId);
    const [row] = await this.db
      .select({ id: conversation.id })
      .from(conversation)
      .where(
        and(
          eq(conversation.lowerCollectorId, lowerCollectorId),
          eq(conversation.upperCollectorId, upperCollectorId),
        ),
      )
      .limit(1);
    return row?.id ?? null;
  }

  private async assertPeerExists(peerId: string): Promise<void> {
    if (!UUID_PATTERN.test(peerId)) {
      throw new NotFoundException("Peer not found");
    }
    const [peerRow] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, peerId))
      .limit(1);
    if (!peerRow) {
      throw new NotFoundException("Peer not found");
    }
  }

  // A new message or Bud bumps the Conversation and brings it back for any participant who hid it.
  private async touchConversation(executor: Pick<Db, "update">, conversationId: string) {
    await executor
      .update(conversation)
      .set({ updatedAt: new Date() })
      .where(eq(conversation.id, conversationId));
    await executor
      .update(conversationParticipant)
      .set({ hiddenAt: null })
      .where(eq(conversationParticipant.conversationId, conversationId));
  }

  async getConversationMessagePhotoBytes(
    userId: string,
    conversationId: string,
    messageId: string,
  ): Promise<Uint8Array> {
    await this.assertConversationParticipant(userId, conversationId);

    const [row] = await this.db
      .select({
        kind: conversationMessage.kind,
        imageObjectKey: conversationMessage.imageObjectKey,
      })
      .from(conversationMessage)
      .where(
        and(
          eq(conversationMessage.id, messageId),
          eq(conversationMessage.conversationId, conversationId),
        ),
      )
      .limit(1);

    if (row?.kind !== "image" || !row.imageObjectKey) {
      throw new NotFoundException("Message photo not found");
    }

    // A message merged in from a per-jersey thread keeps the key of the Conversation it was sent in.
    if (!row.imageObjectKey.startsWith("conversation/")) {
      throw new NotFoundException("Message photo not found");
    }

    const bytes = await this.objectStore.getObject(row.imageObjectKey);
    if (!bytes) {
      throw new NotFoundException("Message photo bytes missing");
    }

    return bytes;
  }

  private async assertConversationParticipant(
    userId: string,
    conversationId: string,
  ): Promise<void> {
    const [participant] = await this.db
      .select({ conversationId: conversationParticipant.conversationId })
      .from(conversationParticipant)
      .where(
        and(
          eq(conversationParticipant.conversationId, conversationId),
          eq(conversationParticipant.userId, userId),
          sql`${conversationParticipant.hiddenAt} IS NULL`,
        ),
      )
      .limit(1);

    if (!participant) {
      throw new NotFoundException("Conversation not found");
    }
  }

  private async assertConversationNotBlocked(
    userId: string,
    conversationId: string,
  ): Promise<string> {
    const [conversationRow] = await this.db
      .select({
        lowerCollectorId: conversation.lowerCollectorId,
        upperCollectorId: conversation.upperCollectorId,
      })
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .limit(1);

    if (!conversationRow) {
      throw new NotFoundException("Conversation not found");
    }

    const peerId =
      conversationRow.lowerCollectorId === userId
        ? conversationRow.upperCollectorId
        : conversationRow.lowerCollectorId;

    if (await this.moderationService.isBlocked(userId, peerId)) {
      throw new NotFoundException("Conversation not found");
    }

    return peerId;
  }

  async getConversationPeer(
    userId: string,
    conversationId: string,
  ): Promise<CollectionConversationPeer> {
    await this.assertConversationParticipant(userId, conversationId);

    const [conversationRow] = await this.db
      .select({
        lowerCollectorId: conversation.lowerCollectorId,
        upperCollectorId: conversation.upperCollectorId,
      })
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .limit(1);

    if (!conversationRow) {
      throw new NotFoundException("Conversation not found");
    }

    const peerId =
      conversationRow.lowerCollectorId === userId
        ? conversationRow.upperCollectorId
        : conversationRow.lowerCollectorId;

    if (await this.moderationService.isBlocked(userId, peerId)) {
      throw new NotFoundException("Conversation not found");
    }

    return collectionConversationPeerSchema.parse({
      ...(await this.loadPeerSummary(peerId)),
      conversationId,
    });
  }

  /**
   * Who a peer is and whether a Conversation with them exists, creating nothing. The id is null when none
   * exists or when the viewer hid it (it returns on send).
   */
  async lookupPeerConversation(
    userId: string,
    peerId: string,
  ): Promise<CollectionConversationPeer> {
    if (peerId === userId) {
      throw new NotFoundException("Peer not found");
    }
    await this.assertPeerExists(peerId);
    if (await this.moderationService.isBlocked(userId, peerId)) {
      throw new NotFoundException("Peer not found");
    }

    const peer = await this.loadPeerSummary(peerId);
    const existingId = await this.findPairConversationId(userId, peerId);

    let conversationId: string | null = null;
    if (existingId) {
      const [participant] = await this.db
        .select({ conversationId: conversationParticipant.conversationId })
        .from(conversationParticipant)
        .where(
          and(
            eq(conversationParticipant.conversationId, existingId),
            eq(conversationParticipant.userId, userId),
            sql`${conversationParticipant.hiddenAt} IS NULL`,
          ),
        )
        .limit(1);
      conversationId = participant ? existingId : null;
    }

    return collectionConversationPeerSchema.parse({ ...peer, conversationId });
  }

  /** What a Collector shows of themselves to a peer: handle, city when shared, public jerseys, avatar. */
  private async loadPeerSummary(peerId: string) {
    const [peerRow] = await this.db
      .select({
        handle: user.handle,
        city: user.city,
        showCity: user.showCity,
        avatarObjectKey: user.avatarObjectKey,
      })
      .from(user)
      .where(eq(user.id, peerId))
      .limit(1);

    if (!peerRow) {
      throw new NotFoundException("Peer not found");
    }

    const [jerseyCountRow] = await this.db
      .select({ count: count() })
      .from(userJersey)
      .where(and(eq(userJersey.userId, peerId), eq(userJersey.private, false)));

    return {
      peerId,
      handle: peerRow.handle,
      jerseyCount: Number(jerseyCountRow?.count ?? 0),
      ...(peerRow.showCity && peerRow.city ? { city: peerRow.city } : {}),
      avatarUrl: peerRow.avatarObjectKey ? `/v1/identity/peers/${peerId}/avatar` : null,
    };
  }

  async listPeerJerseys(
    userId: string,
    peerUserId: string,
    locale: LabelLocale = "da",
  ): Promise<CollectionPeerJerseys> {
    if (peerUserId !== userId && (await this.moderationService.isBlocked(userId, peerUserId))) {
      throw new NotFoundException("Peer not found");
    }

    const [peerRow] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, peerUserId))
      .limit(1);

    if (!peerRow) {
      throw new NotFoundException("Peer not found");
    }

    const rows = await this.db
      .select({
        id: userJersey.id,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        size: userJersey.size,
        seasonLabel: season.label,
        ownerHandle: user.handle,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .innerJoin(user, eq(userJersey.userId, user.id))
      .where(and(eq(userJersey.userId, peerUserId), eq(userJersey.private, false)))
      .orderBy(desc(userJersey.updatedAt));

    if (rows.length === 0) {
      return collectionPeerJerseysSchema.parse({ jerseys: [] });
    }

    const jerseys = await this.decorateDiscoverJerseys(rows, locale);

    return collectionPeerJerseysSchema.parse({ jerseys });
  }

  async hideConversation(userId: string, conversationId: string): Promise<void> {
    await this.assertConversationParticipant(userId, conversationId);

    await this.db
      .update(conversationParticipant)
      .set({ hiddenAt: new Date() })
      .where(
        and(
          eq(conversationParticipant.conversationId, conversationId),
          eq(conversationParticipant.userId, userId),
        ),
      );
  }

  async patchBidding(userId: string, jerseyId: string, rawBody: unknown) {
    const body = collectionBiddingPatchSchema.parse(rawBody);

    const [row] = await this.db
      .select({ id: userJersey.id })
      .from(userJersey)
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException("UserJersey not found");
    }

    await this.db
      .update(userJersey)
      .set({
        // The DB re-checks `private` in the same statement, so a concurrent private
        // toggle cannot leave `private: true` with `biddingEnabled: true` persisted.
        biddingEnabled: sql`case when ${userJersey.private} then false else ${body.biddingEnabled} end`,
        updatedAt: new Date(),
      })
      .where(eq(userJersey.id, jerseyId));

    // A jersey that opens for bids may be what somebody wishes for; a private one is skipped there.
    if (body.biddingEnabled) {
      this.matchQueueService.enqueueForJersey(jerseyId, userId);
      // Not awaited: a much-favourited jersey must not make its owner wait.
      void this.pushFavoritersOfOpened(userId, jerseyId);
    }

    return { jersey: await this.loadOwnJerseyOrThrow(userId, jerseyId) };
  }

  /** Tells each Collector who has the jersey as Favorit. A private jersey never opens. */
  private async pushFavoritersOfOpened(ownerId: string, jerseyId: string): Promise<void> {
    await this.afterCommit(async () => {
      const favoriters = await this.db
        .select({ collectorId: userJerseyFavorite.collectorId })
        .from(userJerseyFavorite)
        .innerJoin(userJersey, eq(userJersey.id, userJerseyFavorite.userJerseyId))
        .where(
          and(
            eq(userJerseyFavorite.userJerseyId, jerseyId),
            eq(userJersey.biddingEnabled, true),
            eq(userJersey.private, false),
          ),
        );
      for (const { collectorId } of favoriters) {
        await this.pushGate.send({
          kind: "favorite-opened",
          recipientId: collectorId,
          actorId: ownerId,
          jerseyId,
        });
      }
    });
  }

  async patchPrivate(userId: string, jerseyId: string, rawBody: unknown) {
    const body = collectionPrivatePatchSchema.parse(rawBody);

    const [row] = await this.db
      .select({ id: userJersey.id, biddingEnabled: userJersey.biddingEnabled })
      .from(userJersey)
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException("UserJersey not found");
    }

    // Private jerseys never bid: setting private true forces biddingEnabled false
    // in the same UPDATE; clearing it keeps whatever the row's value was.
    const biddingEnabled = body.private ? false : row.biddingEnabled;

    await this.db
      .update(userJersey)
      .set({ private: body.private, biddingEnabled, updatedAt: new Date() })
      .where(eq(userJersey.id, jerseyId));

    return { jersey: await this.loadOwnJerseyOrThrow(userId, jerseyId) };
  }

  /**
   * Jersey visibility (CONTEXT.md): one write sets `private` and `bidding_enabled` together, so a
   * move between two steps can never stop at the third.
   */
  async patchVisibility(userId: string, jerseyId: string, rawBody: unknown) {
    const parsed = collectionVisibilityPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const columns = jerseyVisibilityColumns(parsed.data.visibility);

    const opened = await this.db.transaction(async (tx) => {
      // The row lock orders two writes on one jersey, so "was it already open" is not stale.
      const [row] = await tx
        .select({ biddingEnabled: userJersey.biddingEnabled })
        .from(userJersey)
        .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
        .limit(1)
        .for("update");

      if (!row) {
        throw new NotFoundException("UserJersey not found");
      }

      await tx
        .update(userJersey)
        .set({ ...columns, updatedAt: new Date() })
        .where(eq(userJersey.id, jerseyId));

      return columns.biddingEnabled && !row.biddingEnabled;
    });

    // Only a jersey that was not open before: choosing the step it already has tells nobody.
    if (opened) {
      this.matchQueueService.enqueueForJersey(jerseyId, userId);
      // Not awaited: a much-favourited jersey must not make its owner wait.
      void this.pushFavoritersOfOpened(userId, jerseyId);
    }

    return { jersey: await this.loadOwnJerseyOrThrow(userId, jerseyId) };
  }

  /** The signed flag and the story. A field left out of the body stays as it is. */
  async patchStory(userId: string, jerseyId: string, rawBody: unknown) {
    const parsed = collectionStoryPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const body = parsed.data;

    const updated = await this.db
      .update(userJersey)
      .set({
        ...(body.signed === undefined ? {} : { signed: body.signed }),
        ...(body.notes === undefined ? {} : { notes: body.notes || null }),
        updatedAt: new Date(),
      })
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .returning({ id: userJersey.id });

    if (updated.length === 0) {
      throw new NotFoundException("UserJersey not found");
    }

    return { jersey: await this.loadOwnJerseyOrThrow(userId, jerseyId) };
  }

  async updateJersey(userId: string, jerseyId: string, rawBody: unknown) {
    const body = collectionJerseyUpdateSchema.parse(rawBody);

    const [existing] = await this.db
      .select({ id: userJersey.id })
      .from(userJersey)
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException("UserJersey not found");
    }

    const side = await resolveCatalogJerseySide(this.db, {
      clubId: body.clubId,
      nationalTeamId: body.nationalTeamId,
    });
    await assertSeasonLinkedToSide(this.db, side, body.seasonId);

    await this.assertOptionalPlayerScoped(side, body.seasonId, body.playerId);
    await this.assertOptionalPatchesScoped(body.seasonId, body.patchIds);

    await this.db
      .update(userJersey)
      .set({
        clubId: side.clubId,
        nationalTeamId: side.nationalTeamId,
        seasonId: body.seasonId,
        playerId: body.playerId ?? null,
        catalogKitId: body.catalogKitId ?? null,
        type: body.type,
        size: body.size,
        condition: body.condition,
        updatedAt: new Date(),
      })
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)));

    await this.db.delete(userJerseyPatch).where(eq(userJerseyPatch.userJerseyId, jerseyId));
    if (body.patchIds?.length) {
      await this.db.insert(userJerseyPatch).values(
        body.patchIds.map((patchId) => ({
          userJerseyId: jerseyId,
          patchId,
        })),
      );
    }

    return { jersey: await this.loadOwnJerseyOrThrow(userId, jerseyId) };
  }

  /**
   * Adds one photo to a UserJersey the caller owns. The set after the add (existing photos plus
   * the new one) must still pass the same role and cap rules as Save.
   */
  async addJerseyPhoto(
    userId: string,
    jerseyId: string,
    rawBody: unknown,
  ): Promise<CollectionJerseyUpdateResponse> {
    const parsed = collectionSavePhotoSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const photo = parsed.data;

    const [existing] = await this.db
      .select({ id: userJersey.id })
      .from(userJersey)
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .limit(1);
    if (!existing) {
      throw new NotFoundException("UserJersey not found");
    }

    const existingPhotos = await this.db
      .select({ role: userJerseyPhoto.role, label: userJerseyPhoto.label })
      .from(userJerseyPhoto)
      .where(eq(userJerseyPhoto.userJerseyId, jerseyId));

    const photoValidationError = validateJerseyPhotos([
      ...existingPhotos.map((row) => ({ role: row.role, label: row.label ?? undefined })),
      photo,
    ]);
    if (photoValidationError) {
      throw new BadRequestException({ code: photoValidationError });
    }

    const storedPhotos = await this.putSavePhotoObjects(userId, jerseyId, [photo]);
    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(userJerseyPhoto).values(
          storedPhotos.map((stored) => ({
            id: stored.photoId,
            userJerseyId: jerseyId,
            objectKey: stored.objectKey,
            role: stored.photo.role,
            source: stored.photo.source,
            label: stored.photo.role === "other" ? stored.photo.label?.trim() || null : null,
            ocrStatus: "none" as const,
          })),
        );
        await tx
          .update(userJersey)
          .set({ updatedAt: new Date() })
          .where(eq(userJersey.id, jerseyId));
      });
    } catch (error) {
      await this.deleteOrphanedPhotoObjects(storedPhotos.map((stored) => stored.objectKey));
      throw error;
    }

    for (const stored of storedPhotos) {
      this.photoDerivativeQueueService.enqueue(this.objectStore, {
        userId,
        jerseyId,
        photoId: stored.photoId,
        role: stored.photo.role,
        sourceObjectKey: stored.objectKey,
      });
    }

    return { jersey: await this.loadOwnJerseyOrThrow(userId, jerseyId) };
  }

  async deleteOwnJersey(userId: string, jerseyId: string): Promise<void> {
    const [jerseyRow] = await this.db
      .select({
        id: userJersey.id,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
      })
      .from(userJersey)
      .where(and(eq(userJersey.id, jerseyId), eq(userJersey.userId, userId)))
      .limit(1);

    if (!jerseyRow) {
      throw new NotFoundException("UserJersey not found");
    }

    const photoRows = await this.db
      .select({
        id: userJerseyPhoto.id,
        objectKey: userJerseyPhoto.objectKey,
      })
      .from(userJerseyPhoto)
      .where(eq(userJerseyPhoto.userJerseyId, jerseyId));

    const photoBytes = new Map<string, Uint8Array>();
    const keysToDelete = new Set<string>();
    for (const photo of photoRows) {
      if (!photo.objectKey.startsWith(`user/${userId}/${jerseyId}/`)) {
        throw new InternalServerErrorException("Invalid photo object key");
      }
      for (const key of photoObjectKeysForDeletion(photo.objectKey)) {
        keysToDelete.add(key);
      }
    }

    for (const key of keysToDelete) {
      const bytes = await this.objectStore.getObject(key);
      if (bytes) {
        photoBytes.set(key, bytes);
      }
    }

    const deletedKeys: string[] = [];
    try {
      for (const key of keysToDelete) {
        if (!(await this.objectStore.objectExists(key))) {
          continue;
        }
        await this.objectStore.deleteObject(key);
        deletedKeys.push(key);
      }
    } catch {
      for (const key of deletedKeys) {
        const bytes = photoBytes.get(key);
        if (bytes) {
          await this.objectStore.putObject(key, bytes);
        }
      }
      throw new InternalServerErrorException("Failed to delete photo bytes");
    }

    const declined = await this.db.transaction((tx) =>
      deleteUserJerseyRows(tx, { userJerseyId: jerseyId, userId }),
    );

    // The jersey is gone, so the mail reads its facts from the row read above and shows no photo.
    await this.mailBidders(declined, userId, jerseyRow, "jersey-deleted");
  }

  /**
   * Undo of a whole saved batch. Each jersey is removed completely before the next, the same
   * way as a single delete, so a failure leaves no jersey half gone and a retry finishes.
   */
  async deleteOwnJerseys(userId: string, rawBody: unknown): Promise<void> {
    const parsed = collectionDeleteBatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }

    const owned = await this.db
      .select({ id: userJersey.id })
      .from(userJersey)
      .where(and(eq(userJersey.userId, userId), inArray(userJersey.id, parsed.data.jerseyIds)));

    for (const { id } of owned) {
      await this.deleteOwnJersey(userId, id);
    }
  }

  private async loadOwnJerseyOrThrow(userId: string, jerseyId: string): Promise<CollectionJersey> {
    const jerseys = await this.listJerseys(userId);
    const jersey = jerseys.jerseys.find((item) => item.id === jerseyId);
    if (!jersey) {
      throw new NotFoundException("UserJersey not found after update");
    }
    return jersey;
  }

  async discoverJerseys(
    userId: string,
    query: string | undefined,
    locale: LabelLocale = "da",
  ): Promise<CollectionDiscoverJerseys> {
    const blockedPeerIds = await this.moderationService.getBlockedPeerIds(userId);
    const rows = await this.db
      .select({
        id: userJersey.id,
        ownerId: userJersey.userId,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        size: userJersey.size,
        seasonLabel: season.label,
        ownerHandle: user.handle,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .innerJoin(user, eq(userJersey.userId, user.id))
      .where(
        and(
          ne(userJersey.userId, userId),
          eq(userJersey.biddingEnabled, true),
          eq(userJersey.private, false),
        ),
      )
      .orderBy(desc(userJersey.updatedAt));

    const visibleRows = rows.filter((row) => !blockedPeerIds.has(row.ownerId));

    if (visibleRows.length === 0) {
      return collectionDiscoverJerseysSchema.parse({ jerseys: [] });
    }

    const { clubLabels, nationalTeamLabels } = await this.loadSideLabels(visibleRows, locale);
    const normalizedQuery = query?.trim().toLowerCase() ?? "";

    const filteredRows = visibleRows.filter((row) => {
      const side = discoverJerseySideFromLabels(row, clubLabels, nationalTeamLabels);
      if (!side) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const haystack = `${side.clubLabel} ${row.seasonLabel}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });

    if (filteredRows.length === 0) {
      return collectionDiscoverJerseysSchema.parse({ jerseys: [] });
    }

    const photosByJersey = await this.loadPhotosForJerseys(filteredRows.map((row) => row.id));

    const jerseys = filteredRows.flatMap((row) => {
      const side = discoverJerseySideFromLabels(row, clubLabels, nationalTeamLabels);
      const photos = photosByJersey.get(row.id);
      if (!side || !photos || photos.length === 0) {
        return [];
      }

      return [
        {
          id: row.id,
          ...side,
          seasonId: row.seasonId,
          type: row.type,
          size: row.size,
          seasonLabel: row.seasonLabel,
          ownerHandle: row.ownerHandle,
          photos,
        },
      ];
    });

    return collectionDiscoverJerseysSchema.parse({ jerseys });
  }

  async listShowcaseJerseys(locale: LabelLocale = "da"): Promise<CollectionShowcaseJerseys> {
    const rows = await this.db
      .select({
        id: userJersey.id,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        seasonLabel: season.label,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .where(eq(userJersey.private, false))
      .orderBy(desc(userJersey.updatedAt))
      .limit(COLLECTION_SHOWCASE_JERSEY_CAP);

    if (rows.length === 0) {
      return collectionShowcaseJerseysSchema.parse({ jerseys: [] });
    }

    const clubIds = uniqueNonNullIds(rows.map((row) => row.clubId));
    const nationalTeamIds = uniqueNonNullIds(rows.map((row) => row.nationalTeamId));
    const [clubLabels, nationalTeamLabels, photosByJersey] = await Promise.all([
      this.resolveEntityLabels("club", clubIds, locale),
      this.resolveEntityLabels("national_team", nationalTeamIds, locale),
      this.loadPhotosForJerseys(
        rows.map((row) => row.id),
        "showcase",
      ),
    ]);

    const jerseys = rows.flatMap((row) => {
      const side = discoverJerseySideFromLabels(row, clubLabels, nationalTeamLabels);
      const photos = photosByJersey.get(row.id);
      if (!side || !photos || photos.length === 0) {
        return [];
      }

      return [
        {
          id: row.id,
          clubLabel: side.clubLabel,
          seasonLabel: row.seasonLabel,
          type: row.type,
          photos,
        },
      ];
    });

    return collectionShowcaseJerseysSchema.parse({ jerseys });
  }

  /** The Clubs and NationalTeams the Collector has a UserJersey from. */
  private async ownSideIds(userId: string): Promise<Set<string>> {
    const rows = await this.db
      .selectDistinct({ clubId: userJersey.clubId, nationalTeamId: userJersey.nationalTeamId })
      .from(userJersey)
      .where(eq(userJersey.userId, userId));
    return new Set(rows.flatMap((row) => row.clubId ?? row.nationalTeamId ?? []));
  }

  /** The requester's own jerseys as a file. Built from the same list the app shows them in. */
  async exportCollection(
    userId: string,
    format: CollectionExportFormat,
    locale: LabelLocale = "da",
  ): Promise<{ fileName: string; contentType: string; bytes: Buffer }> {
    const [owner] = await this.db
      .select({ handle: user.handle })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!owner) {
      throw new UnauthorizedException();
    }
    const { jerseys } = await this.listJerseys(userId, locale);
    const createdAt = new Date();
    const fileName = `kitcollective-${createdAt.toISOString().slice(0, 10)}.${format}`;

    if (format === "csv") {
      return { fileName, contentType: "text/csv; charset=utf-8", bytes: collectionCsv(jerseys) };
    }

    const thumbnail = async (jersey: CollectionJersey) => {
      const photo = jersey.photos.find((item) => item.role === "front") ?? jersey.photos[0];
      if (!photo) {
        return null;
      }
      try {
        const original = await this.getPhotoBytes(userId, photo.id);
        return await sharp(original)
          .rotate()
          .resize(224, 280, { fit: "cover" })
          .jpeg({ quality: 75 })
          .toBuffer();
      } catch (error) {
        // One unreadable photo must not cost the Collector the whole list.
        this.logger.warn(`Export: no photo for UserJersey ${jersey.id}: ${String(error)}`);
        return null;
      }
    };
    const bytes = await collectionPdf({ handle: owner.handle, createdAt, jerseys, thumbnail });
    return { fileName, contentType: "application/pdf", bytes };
  }

  async discoverHome(userId: string, locale: LabelLocale = "da"): Promise<CollectionDiscoverHome> {
    const blockedPeerIds = await this.moderationService.getBlockedPeerIds(userId);
    const rows = await this.db
      .select({
        id: userJersey.id,
        ownerId: userJersey.userId,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        size: userJersey.size,
        biddingEnabled: userJersey.biddingEnabled,
        seasonLabel: season.label,
        ownerHandle: user.handle,
        ownerAvatarObjectKey: user.avatarObjectKey,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .innerJoin(user, eq(userJersey.userId, user.id))
      .where(and(ne(userJersey.userId, userId), eq(userJersey.private, false)))
      .orderBy(desc(userJersey.updatedAt));

    const [requester] = await this.db
      .select({ personalised: user.privacyPersonalised })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    const personalised = requester?.personalised ?? true;

    const visibleRows = rows.filter((row) => !blockedPeerIds.has(row.ownerId));
    if (visibleRows.length === 0) {
      return collectionDiscoverHomeSchema.parse({ personalised });
    }

    const moreJerseys = await this.decorateDiscoverJerseys(visibleRows, locale);

    const rowById = new Map(visibleRows.map((row) => [row.id, row]));
    const clubCopies = new Map<string, { label: string; count: number }>();
    const nationalTeamCopies = new Map<string, { label: string; count: number }>();
    const collectorCopies = new Map<
      string,
      { row: (typeof visibleRows)[number]; jerseyCount: number; openForBidCount: number }
    >();
    for (const jersey of moreJerseys) {
      const row = rowById.get(jersey.id);
      if (!row) {
        continue;
      }
      if (jersey.clubId) {
        const entry = clubCopies.get(jersey.clubId) ?? { label: jersey.clubLabel, count: 0 };
        entry.count += 1;
        clubCopies.set(jersey.clubId, entry);
      } else if (jersey.nationalTeamId) {
        const entry = nationalTeamCopies.get(jersey.nationalTeamId) ?? {
          label: jersey.clubLabel,
          count: 0,
        };
        entry.count += 1;
        nationalTeamCopies.set(jersey.nationalTeamId, entry);
      }
      const collector = collectorCopies.get(row.ownerId) ?? {
        row,
        jerseyCount: 0,
        openForBidCount: 0,
      };
      collector.jerseyCount += 1;
      if (row.biddingEnabled) {
        collector.openForBidCount += 1;
      }
      collectorCopies.set(row.ownerId, collector);
    }

    const byCopiesThenLabel = (
      left: { label: string; count: number },
      right: { label: string; count: number },
    ) => right.count - left.count || left.label.localeCompare(right.label, "da");

    const clubs = [...clubCopies.entries()]
      .map(([clubId, entry]) => ({ clubId, label: entry.label, count: entry.count }))
      .sort(byCopiesThenLabel)
      .map(({ clubId, label, count }) => ({ clubId, clubLabel: label, jerseyCount: count }));
    const nationalTeams = [...nationalTeamCopies.entries()]
      .map(([nationalTeamId, entry]) => ({
        nationalTeamId,
        label: entry.label,
        count: entry.count,
      }))
      .sort(byCopiesThenLabel)
      .map(({ nationalTeamId, label, count }) => ({
        nationalTeamId,
        nationalTeamLabel: label,
        jerseyCount: count,
      }));

    const openForBid = moreJerseys.filter((jersey) => rowById.get(jersey.id)?.biddingEnabled);
    if (personalised) {
      // Suggestions from my collection: my own sides first, each group still newest first.
      const mine = await this.ownSideIds(userId);
      const isMine = (jersey: (typeof openForBid)[number]) =>
        Number(mine.has(jersey.clubId ?? jersey.nationalTeamId ?? ""));
      openForBid.sort((left, right) => isMine(right) - isMine(left));
    }

    const collectors = [...collectorCopies.entries()].map(([ownerId, entry]) => ({
      handle: entry.row.ownerHandle,
      initial: handleInitial(entry.row.ownerHandle),
      avatarUrl: entry.row.ownerAvatarObjectKey ? `/v1/identity/peers/${ownerId}/avatar` : null,
      jerseyCount: entry.jerseyCount,
      openForBidCount: entry.openForBidCount,
    }));

    const jerseyById = new Map(moreJerseys.map((jersey) => [jersey.id, jersey]));
    // Only what is still visible: private and blocked copies are not in the map.
    const recentlySeen = (await recentlySeenJerseyIds(this.db, userId)).flatMap(
      (id) => jerseyById.get(id) ?? [],
    );

    return collectionDiscoverHomeSchema.parse({
      personalised,
      ...(recentlySeen.length > 0 ? { recentlySeen } : {}),
      ...(clubs.length > 0 ? { clubs } : {}),
      ...(nationalTeams.length > 0 ? { nationalTeams } : {}),
      ...(openForBid.length > 0 ? { openForBid } : {}),
      ...(collectors.length > 0 ? { collectors } : {}),
      ...(moreJerseys.length > 0 ? { moreJerseys } : {}),
    });
  }

  async discoverCatalogDrill(
    userId: string,
    kind: "club" | "national_team" | "player" | "kit",
    entityId: string,
    locale: LabelLocale = "da",
  ): Promise<CollectionDiscoverCatalogDrill> {
    const title = await this.resolveCatalogDrillTitle(kind, entityId, locale);
    if (!title) {
      throw new NotFoundException("Catalog drill not found");
    }

    const blockedPeerIds = await this.moderationService.getBlockedPeerIds(userId);
    const baseWhere = and(ne(userJersey.userId, userId), eq(userJersey.private, false));
    const drillSelect = {
      id: userJersey.id,
      ownerId: userJersey.userId,
      clubId: userJersey.clubId,
      nationalTeamId: userJersey.nationalTeamId,
      seasonId: userJersey.seasonId,
      type: userJersey.type,
      size: userJersey.size,
      seasonLabel: season.label,
      ownerHandle: user.handle,
      playerId: userJersey.playerId,
      biddingEnabled: userJersey.biddingEnabled,
      ownerCity: user.city,
      ownerShowCity: user.showCity,
      ownerCountryId: user.countryId,
    } as const;

    const rows =
      kind === "club"
        ? await this.db
            .select(drillSelect)
            .from(userJersey)
            .innerJoin(season, eq(userJersey.seasonId, season.id))
            .innerJoin(user, eq(userJersey.userId, user.id))
            .where(and(baseWhere, eq(userJersey.clubId, entityId)))
            .orderBy(desc(userJersey.updatedAt))
        : kind === "national_team"
          ? await this.db
              .select(drillSelect)
              .from(userJersey)
              .innerJoin(season, eq(userJersey.seasonId, season.id))
              .innerJoin(user, eq(userJersey.userId, user.id))
              .where(and(baseWhere, eq(userJersey.nationalTeamId, entityId)))
              .orderBy(desc(userJersey.updatedAt))
          : kind === "player"
            ? await this.db
                .select(drillSelect)
                .from(userJersey)
                .innerJoin(season, eq(userJersey.seasonId, season.id))
                .innerJoin(user, eq(userJersey.userId, user.id))
                .leftJoin(
                  playerClubSeason,
                  and(
                    eq(playerClubSeason.clubId, userJersey.clubId),
                    eq(playerClubSeason.seasonId, userJersey.seasonId),
                    eq(playerClubSeason.playerId, entityId),
                  ),
                )
                .leftJoin(
                  playerNationalTeamSeason,
                  and(
                    eq(playerNationalTeamSeason.nationalTeamId, userJersey.nationalTeamId),
                    eq(playerNationalTeamSeason.seasonId, userJersey.seasonId),
                    eq(playerNationalTeamSeason.playerId, entityId),
                  ),
                )
                .where(
                  and(
                    baseWhere,
                    or(
                      sql`${playerClubSeason.playerId} IS NOT NULL`,
                      sql`${playerNationalTeamSeason.playerId} IS NOT NULL`,
                    ),
                  ),
                )
                .orderBy(desc(userJersey.updatedAt))
            : await this.db
                .select(drillSelect)
                .from(userJersey)
                .innerJoin(season, eq(userJersey.seasonId, season.id))
                .innerJoin(user, eq(userJersey.userId, user.id))
                .where(and(baseWhere, eq(userJersey.catalogKitId, entityId)))
                .orderBy(desc(userJersey.updatedAt));

    const visibleRows = rows.filter((row) => !blockedPeerIds.has(row.ownerId));
    const decorated = await this.decorateDiscoverJerseys(visibleRows, locale);
    const jerseys =
      kind === "club" || kind === "national_team"
        ? await this.addDiscoverCards(decorated, visibleRows, locale)
        : decorated;

    return collectionDiscoverCatalogDrillSchema.parse({
      kind,
      id: entityId,
      title,
      count: jerseys.length,
      jerseys,
    });
  }

  async discoverTypeahead(
    userId: string,
    query: string | undefined,
    locale: LabelLocale = "da",
  ): Promise<CollectionDiscoverTypeahead> {
    const normalizedQuery = query?.trim() ?? "";
    if (!normalizedQuery) {
      throw new BadRequestException("Query is required");
    }

    const pattern = `%${normalizedQuery}%`;
    const blockedPeerIds = await this.moderationService.getBlockedPeerIds(userId);

    const jerseyRows = await this.db
      .select({
        id: userJersey.id,
        ownerId: userJersey.userId,
        catalogKitId: userJersey.catalogKitId,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        size: userJersey.size,
        seasonLabel: season.label,
        ownerHandle: user.handle,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .innerJoin(user, eq(userJersey.userId, user.id))
      .where(and(ne(userJersey.userId, userId), eq(userJersey.private, false)))
      .orderBy(desc(userJersey.updatedAt));

    // Every hit count comes from this one set (not own, not private, owner not blocked, and
    // decorated exactly like the catalog drill) so a hit count equals the drill count.
    const visibleJerseyRows = jerseyRows.filter((row) => !blockedPeerIds.has(row.ownerId));
    const decoratedJerseys = await this.decorateDiscoverJerseys(visibleJerseyRows, locale);
    const jerseyRowById = new Map(visibleJerseyRows.map((row) => [row.id, row]));
    const clubCounts = new Map<string, number>();
    const nationalTeamCounts = new Map<string, number>();
    const kitCounts = new Map<string, number>();
    const kitThumbByKitId = new Map<string, CollectionJersey["photos"][number]>();
    const ownerCounts = new Map<string, number>();
    const bump = (counts: Map<string, number>, key: string) =>
      counts.set(key, (counts.get(key) ?? 0) + 1);
    for (const jersey of decoratedJerseys) {
      const row = jerseyRowById.get(jersey.id);
      if (!row) {
        continue;
      }
      if (jersey.clubId) {
        bump(clubCounts, jersey.clubId);
      }
      if (jersey.nationalTeamId) {
        bump(nationalTeamCounts, jersey.nationalTeamId);
      }
      bump(ownerCounts, row.ownerId);
      if (row.catalogKitId) {
        bump(kitCounts, row.catalogKitId);
        // Rows are newest first, so the first visible copy of a kit supplies its photo.
        const photo = jersey.photos[0];
        if (photo && !kitThumbByKitId.has(row.catalogKitId)) {
          kitThumbByKitId.set(row.catalogKitId, photo);
        }
      }
    }

    const clubMatches = await this.db
      .selectDistinct({ entityId: catalogLabel.entityId })
      .from(catalogLabel)
      .where(and(eq(catalogLabel.entityType, "club"), sql`${catalogLabel.text} ilike ${pattern}`));
    const clubIds = clubMatches.map((row) => row.entityId);
    const clubLabels = await this.resolveEntityLabels("club", clubIds, locale);
    const clubs = clubIds.flatMap((clubId) => {
      const clubLabel = clubLabels.get(clubId);
      return clubLabel ? [{ clubId, clubLabel, jerseyCount: clubCounts.get(clubId) ?? 0 }] : [];
    });

    const nationalTeamMatches = await this.db
      .selectDistinct({ entityId: catalogLabel.entityId })
      .from(catalogLabel)
      .where(
        and(
          eq(catalogLabel.entityType, "national_team"),
          sql`${catalogLabel.text} ilike ${pattern}`,
        ),
      );
    const nationalTeamIds = nationalTeamMatches.map((row) => row.entityId);
    const nationalTeamLabels = await this.resolveEntityLabels(
      "national_team",
      nationalTeamIds,
      locale,
    );
    const nationalTeams: NonNullable<CollectionDiscoverTypeahead["nationalTeams"]> =
      nationalTeamIds.flatMap((nationalTeamId) => {
        const nationalTeamLabel = nationalTeamLabels.get(nationalTeamId);
        return nationalTeamLabel
          ? [
              {
                nationalTeamId,
                nationalTeamLabel,
                jerseyCount: nationalTeamCounts.get(nationalTeamId) ?? 0,
              },
            ]
          : [];
      });

    const playerMatches = await this.db
      .selectDistinct({ entityId: catalogLabel.entityId })
      .from(catalogLabel)
      .where(
        and(eq(catalogLabel.entityType, "player"), sql`${catalogLabel.text} ilike ${pattern}`),
      );
    const playerIds = playerMatches.map((row) => row.entityId);
    const playerLabels = await this.resolveEntityLabels("player", playerIds, locale);
    const squadSeasons = await this.loadTypeaheadSquadSeasons(playerIds);
    const players: CollectionDiscoverTypeaheadPlayer[] = playerIds.flatMap((playerId) => {
      const playerLabel = playerLabels.get(playerId);
      if (!playerLabel) {
        return [];
      }
      const squad = squadSeasons.get(playerId);
      const jerseyCount = squad
        ? decoratedJerseys.filter((jersey) =>
            jersey.clubId
              ? squad.clubSeasons.has(`${jersey.clubId}:${jersey.seasonId}`)
              : jersey.nationalTeamId
                ? squad.nationalTeamSeasons.has(`${jersey.nationalTeamId}:${jersey.seasonId}`)
                : false,
          ).length
        : 0;
      return [{ playerId, playerLabel, jerseyCount, number: squad?.number ?? null }];
    });

    const kitRows = await this.db
      .select({
        id: kit.id,
        clubId: kit.clubId,
        nationalTeamId: kit.nationalTeamId,
        type: kit.type,
        seasonLabel: season.label,
      })
      .from(kit)
      .innerJoin(season, eq(kit.seasonId, season.id));
    const kitClubIds = uniqueNonNullIds(kitRows.map((row) => row.clubId));
    const kitNationalTeamIds = uniqueNonNullIds(kitRows.map((row) => row.nationalTeamId));
    const [kitClubLabels, kitNationalTeamLabels, kitClubSearchTexts, kitNationalTeamSearchTexts] =
      await Promise.all([
        this.resolveEntityLabels("club", kitClubIds, locale),
        this.resolveEntityLabels("national_team", kitNationalTeamIds, locale),
        this.resolveEntitySearchTexts("club", kitClubIds),
        this.resolveEntitySearchTexts("national_team", kitNationalTeamIds),
      ]);
    const kits: CollectionDiscoverTypeaheadKit[] = kitRows.flatMap((row) => {
      const sideLabel = row.clubId
        ? kitClubLabels.get(row.clubId)
        : row.nationalTeamId
          ? kitNationalTeamLabels.get(row.nationalTeamId)
          : undefined;
      if (!sideLabel) {
        return [];
      }
      const searchTexts = row.clubId
        ? (kitClubSearchTexts.get(row.clubId) ?? [])
        : row.nationalTeamId
          ? (kitNationalTeamSearchTexts.get(row.nationalTeamId) ?? [])
          : [];
      if (
        !typeaheadTextMatches(
          [...searchTexts, row.seasonLabel, KIT_TYPE_LABELS_DA[row.type]],
          normalizedQuery,
        )
      ) {
        return [];
      }
      return [
        {
          kitId: row.id,
          label: `${sideLabel} ${row.seasonLabel} ${KIT_TYPE_LABELS_DA[row.type]}`,
          jerseyCount: kitCounts.get(row.id) ?? 0,
          photo: kitThumbByKitId.get(row.id) ?? null,
        },
      ];
    });

    const collectorRows = await this.db
      .select({
        id: user.id,
        handle: user.handle,
        avatarObjectKey: user.avatarObjectKey,
      })
      .from(user)
      .where(and(ne(user.id, userId), sql`${user.handle} ilike ${pattern}`));
    const collectors = collectorRows
      .filter((row) => !blockedPeerIds.has(row.id))
      .map((row) => ({
        handle: row.handle,
        initial: handleInitial(row.handle),
        avatarUrl: row.avatarObjectKey ? `/v1/identity/peers/${row.id}/avatar` : null,
        jerseyCount: ownerCounts.get(row.id) ?? 0,
      }));

    const jerseyClubIds = uniqueNonNullIds(visibleJerseyRows.map((row) => row.clubId));
    const jerseyNationalTeamIds = uniqueNonNullIds(
      visibleJerseyRows.map((row) => row.nationalTeamId),
    );
    const [jerseyClubSearchTexts, jerseyNationalTeamSearchTexts] = await Promise.all([
      this.resolveEntitySearchTexts("club", jerseyClubIds),
      this.resolveEntitySearchTexts("national_team", jerseyNationalTeamIds),
    ]);
    const jerseys = decoratedJerseys.filter((jersey) => {
      const searchTexts = jersey.clubId
        ? (jerseyClubSearchTexts.get(jersey.clubId) ?? [])
        : jersey.nationalTeamId
          ? (jerseyNationalTeamSearchTexts.get(jersey.nationalTeamId) ?? [])
          : [];
      return typeaheadTextMatches(
        [...searchTexts, jersey.clubLabel, jersey.seasonLabel, jersey.ownerHandle],
        normalizedQuery,
      );
    });

    return collectionDiscoverTypeaheadSchema.parse({
      ...(clubs.length > 0 ? { clubs } : {}),
      ...(nationalTeams.length > 0 ? { nationalTeams } : {}),
      ...(kits.length > 0 ? { kits } : {}),
      ...(players.length > 0 ? { players } : {}),
      ...(collectors.length > 0 ? { collectors } : {}),
      ...(jerseys.length > 0 ? { jerseys } : {}),
    });
  }

  /**
   * Squad membership keys (`sideId:seasonId`) per player, the same pairs the player drill joins on,
   * plus the squad number of the player's most recent season that has one. One query per squad table.
   */
  private async loadTypeaheadSquadSeasons(playerIds: string[]) {
    const byPlayer = new Map<
      string,
      { clubSeasons: Set<string>; nationalTeamSeasons: Set<string>; number: number | null }
    >();
    if (playerIds.length === 0) {
      return byPlayer;
    }

    const [clubSquads, nationalTeamSquads] = await Promise.all([
      this.db
        .select({
          playerId: playerClubSeason.playerId,
          sideId: playerClubSeason.clubId,
          seasonId: playerClubSeason.seasonId,
          squadNumber: playerClubSeason.squadNumber,
          startsOn: season.startsOn,
        })
        .from(playerClubSeason)
        .innerJoin(season, eq(playerClubSeason.seasonId, season.id))
        .where(inArray(playerClubSeason.playerId, playerIds)),
      this.db
        .select({
          playerId: playerNationalTeamSeason.playerId,
          sideId: playerNationalTeamSeason.nationalTeamId,
          seasonId: playerNationalTeamSeason.seasonId,
          squadNumber: playerNationalTeamSeason.squadNumber,
          startsOn: season.startsOn,
        })
        .from(playerNationalTeamSeason)
        .innerJoin(season, eq(playerNationalTeamSeason.seasonId, season.id))
        .where(inArray(playerNationalTeamSeason.playerId, playerIds)),
    ]);

    const latestNumber = new Map<string, { startsOn: string; number: number }>();
    const entryFor = (playerId: string) => {
      let entry = byPlayer.get(playerId);
      if (!entry) {
        entry = { clubSeasons: new Set(), nationalTeamSeasons: new Set(), number: null };
        byPlayer.set(playerId, entry);
      }
      return entry;
    };
    const noteNumber = (playerId: string, startsOn: string, squadNumber: number | null) => {
      if (squadNumber === null) {
        return;
      }
      const current = latestNumber.get(playerId);
      // Club squad rows are noted first, so a club number wins a tie on the same season start.
      if (!current || startsOn > current.startsOn) {
        latestNumber.set(playerId, { startsOn, number: squadNumber });
      }
    };

    for (const row of clubSquads) {
      entryFor(row.playerId).clubSeasons.add(`${row.sideId}:${row.seasonId}`);
      noteNumber(row.playerId, row.startsOn, row.squadNumber);
    }
    for (const row of nationalTeamSquads) {
      entryFor(row.playerId).nationalTeamSeasons.add(`${row.sideId}:${row.seasonId}`);
      noteNumber(row.playerId, row.startsOn, row.squadNumber);
    }
    for (const [playerId, latest] of latestNumber) {
      entryFor(playerId).number = latest.number;
    }

    return byPlayer;
  }

  async getPeerJersey(
    userId: string,
    jerseyId: string,
    locale: LabelLocale = "da",
  ): Promise<CollectionPeerJersey> {
    const [row] = await this.db
      .select({
        id: userJersey.id,
        userId: userJersey.userId,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        seasonLabel: season.label,
        ownerHandle: user.handle,
        size: userJersey.size,
        condition: userJersey.condition,
        playerId: userJersey.playerId,
        ownerCity: user.city,
        ownerShowCity: user.showCity,
        biddingEnabled: userJersey.biddingEnabled,
        private: userJersey.private,
      })
      .from(userJersey)
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .innerJoin(user, eq(userJersey.userId, user.id))
      .where(eq(userJersey.id, jerseyId))
      .limit(1);

    // Own copies, private copies, blocked peers, and unknown ids are indistinguishable.
    if (!row || row.userId === userId || row.private) {
      throw new NotFoundException("UserJersey not found");
    }

    if (await this.moderationService.isBlocked(userId, row.userId)) {
      throw new NotFoundException("UserJersey not found");
    }

    const { clubLabels, nationalTeamLabels } = await this.loadSideLabels([row], locale);
    const side = discoverJerseySideFromLabels(row, clubLabels, nationalTeamLabels);
    if (!side) {
      throw new NotFoundException("Club label missing");
    }

    const photosByJersey = await this.loadPhotosForJerseys([row.id]);
    const photos = photosByJersey.get(row.id);
    if (!photos || photos.length === 0) {
      throw new NotFoundException("Photos missing");
    }

    const [playerFieldsByJersey, patchesByJersey, [ownerJerseyCountRow], [myPendingBid]] =
      await Promise.all([
        this.loadPlayerFieldsForJerseys([row], locale),
        this.loadPatchesForJerseys([row.id], locale),
        this.db
          .select({ count: count() })
          .from(userJersey)
          .where(and(eq(userJersey.userId, row.userId), eq(userJersey.private, false))),
        // The requester's own pending Bud only, the same predicate sendBid refuses a second one on.
        this.db
          .select({
            amountDkk: conversationMessage.bidAmountDkk,
            conversationId: conversationMessage.conversationId,
          })
          .from(conversationMessage)
          .where(
            and(
              eq(conversationMessage.senderId, userId),
              eq(conversationMessage.userJerseyId, jerseyId),
              eq(conversationMessage.kind, "bid"),
              eq(conversationMessage.bidStatus, "pending"),
            ),
          )
          .limit(1),
      ]);
    const playerFields = playerFieldsByJersey.get(row.id);

    await rememberSeenJersey(this.db, userId, row.id);

    return collectionPeerJerseySchema.parse({
      id: row.id,
      ...side,
      seasonId: row.seasonId,
      type: row.type,
      seasonLabel: row.seasonLabel,
      ownerHandle: row.ownerHandle,
      ownerId: row.userId,
      ownerInitial: handleInitial(row.ownerHandle),
      biddingEnabled: row.biddingEnabled,
      size: row.size,
      condition: row.condition,
      playerLabel: playerFields?.label ?? null,
      playerNumber: playerFields?.number ?? null,
      patches: patchesByJersey.get(row.id) ?? [],
      ownerCity: row.ownerShowCity && row.ownerCity ? row.ownerCity : null,
      ownerJerseyCount: Number(ownerJerseyCountRow?.count ?? 0),
      photos,
      myPendingBid: myPendingBid ?? null,
    });
  }

  async listFavorites(userId: string, locale: LabelLocale = "da"): Promise<CollectionFavorites> {
    const rows = await this.db
      .select({
        userJerseyId: userJerseyFavorite.userJerseyId,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        type: userJersey.type,
        seasonLabel: season.label,
      })
      .from(userJerseyFavorite)
      .innerJoin(userJersey, eq(userJerseyFavorite.userJerseyId, userJersey.id))
      .innerJoin(season, eq(userJersey.seasonId, season.id))
      .where(and(eq(userJerseyFavorite.collectorId, userId), eq(userJersey.private, false)))
      .orderBy(desc(userJerseyFavorite.createdAt));

    if (rows.length === 0) {
      return collectionFavoritesSchema.parse({ favorites: [] });
    }

    const clubIds = uniqueNonNullIds(rows.map((row) => row.clubId));
    const nationalTeamIds = uniqueNonNullIds(rows.map((row) => row.nationalTeamId));
    const [clubLabels, nationalTeamLabels, photosByJersey] = await Promise.all([
      this.resolveEntityLabels("club", clubIds, locale),
      this.resolveEntityLabels("national_team", nationalTeamIds, locale),
      this.loadPhotosForJerseys(rows.map((row) => row.userJerseyId)),
    ]);

    const favorites = rows.flatMap((row) => {
      const side = discoverJerseySideFromLabels(row, clubLabels, nationalTeamLabels);
      const photos = photosByJersey.get(row.userJerseyId);
      if (!side || !photos || photos.length === 0) {
        return [];
      }

      return [
        {
          userJerseyId: row.userJerseyId,
          photoUrl: photos[0]?.photoUrl,
          clubLabel: side.clubLabel,
          seasonLabel: row.seasonLabel,
          type: row.type,
        },
      ];
    });

    return collectionFavoritesSchema.parse({ favorites });
  }

  async addFavorite(userId: string, rawBody: unknown): Promise<void> {
    const body = collectionAddFavoriteRequestSchema.parse(rawBody);

    const [jerseyRow] = await this.db
      .select({ ownerId: userJersey.userId })
      .from(userJersey)
      .where(eq(userJersey.id, body.userJerseyId))
      .limit(1);

    if (!jerseyRow) {
      throw new NotFoundException("UserJersey not found");
    }

    if (jerseyRow.ownerId === userId) {
      throw new ForbiddenException("Cannot favorite your own UserJersey");
    }

    await this.db
      .insert(userJerseyFavorite)
      .values({
        collectorId: userId,
        userJerseyId: body.userJerseyId,
      })
      .onConflictDoNothing({
        target: [userJerseyFavorite.collectorId, userJerseyFavorite.userJerseyId],
      });
  }

  async removeFavorite(userId: string, userJerseyId: string): Promise<void> {
    const deleted = await this.db
      .delete(userJerseyFavorite)
      .where(
        and(
          eq(userJerseyFavorite.collectorId, userId),
          eq(userJerseyFavorite.userJerseyId, userJerseyId),
        ),
      )
      .returning({ id: userJerseyFavorite.id });

    if (deleted.length === 0) {
      throw new NotFoundException("Favorite not found");
    }
  }

  async sendBid(
    userId: string,
    jerseyId: string,
    rawBody: unknown,
  ): Promise<CollectionSendBidResponse> {
    const body = collectionSendBidRequestSchema.parse(rawBody);

    const [jerseyRow] = await this.db
      .select({
        id: userJersey.id,
        ownerId: userJersey.userId,
        biddingEnabled: userJersey.biddingEnabled,
        clubId: userJersey.clubId,
        nationalTeamId: userJersey.nationalTeamId,
        seasonId: userJersey.seasonId,
        type: userJersey.type,
        size: userJersey.size,
      })
      .from(userJersey)
      .where(eq(userJersey.id, jerseyId))
      .limit(1);

    if (!jerseyRow) {
      throw new NotFoundException("UserJersey not found");
    }

    if (jerseyRow.ownerId === userId) {
      throw new ForbiddenException("Cannot bid on your own UserJersey");
    }

    if (!jerseyRow.biddingEnabled) {
      throw new BadRequestException("Bidding is not enabled for this UserJersey");
    }

    if (await this.moderationService.isBlocked(userId, jerseyRow.ownerId)) {
      throw new ForbiddenException("Cannot start a conversation with this collector");
    }

    const [pendingBid] = await this.db
      .select({ id: conversationMessage.id })
      .from(conversationMessage)
      .where(
        and(
          eq(conversationMessage.senderId, userId),
          eq(conversationMessage.userJerseyId, jerseyId),
          eq(conversationMessage.kind, "bid"),
          eq(conversationMessage.bidStatus, "pending"),
        ),
      )
      .limit(1);

    if (pendingBid) {
      throw new ConflictException("A pending bid on this UserJersey already exists");
    }

    const conversationId = await this.findOrCreatePairConversation(userId, jerseyRow.ownerId);

    const [insertedMessage] = await this.db
      .insert(conversationMessage)
      .values({
        conversationId,
        senderId: userId,
        kind: "bid",
        bidAmountDkk: body.amountDkk,
        bidStatus: "pending",
        userJerseyId: jerseyRow.id,
        jerseyClubId: jerseyRow.clubId,
        jerseyNationalTeamId: jerseyRow.nationalTeamId,
        jerseySeasonId: jerseyRow.seasonId,
        jerseyType: jerseyRow.type,
        jerseySize: jerseyRow.size,
      })
      .returning({ id: conversationMessage.id });

    if (!insertedMessage) {
      throw new BadRequestException("Could not create bid message");
    }

    await this.touchConversation(this.db, conversationId);

    await this.mailOwnerOfBid({
      bidderId: userId,
      ownerId: jerseyRow.ownerId,
      jersey: jerseyRow,
      amountDkk: body.amountDkk,
      conversationId,
      messageId: insertedMessage.id,
    });

    return collectionSendBidResponseSchema.parse({
      conversationId,
      messageId: insertedMessage.id,
    });
  }

  async respondBid(
    userId: string,
    conversationId: string,
    messageId: string,
    rawBody: unknown,
  ): Promise<CollectionRespondBidResponse> {
    await this.assertConversationParticipant(userId, conversationId);
    await this.assertConversationNotBlocked(userId, conversationId);
    const body = collectionRespondBidRequestSchema.parse(rawBody);

    const [messageRow] = await this.db
      .select({
        kind: conversationMessage.kind,
        bidStatus: conversationMessage.bidStatus,
        senderId: conversationMessage.senderId,
        jerseyOwnerId: userJersey.userId,
        userJerseyId: userJersey.id,
      })
      .from(conversationMessage)
      .leftJoin(userJersey, eq(conversationMessage.userJerseyId, userJersey.id))
      .where(
        and(
          eq(conversationMessage.id, messageId),
          eq(conversationMessage.conversationId, conversationId),
        ),
      )
      .limit(1);

    if (messageRow?.kind !== "bid") {
      throw new NotFoundException("Bid message not found");
    }

    // A Bud whose UserJersey is gone has no owner left to answer it.
    const { userJerseyId, jerseyOwnerId } = messageRow;
    if (!userJerseyId || !jerseyOwnerId) {
      throw new BadRequestException("Bid is not pending");
    }

    if (jerseyOwnerId !== userId) {
      throw new ForbiddenException("Only the UserJersey owner can accept or decline bids");
    }

    if (messageRow.senderId === userId) {
      throw new ForbiddenException("Cannot respond to your own bid");
    }

    if (messageRow.bidStatus !== "pending") {
      throw new BadRequestException("Bid is not pending");
    }

    const bidStatus = body.decision === "accept" ? "accepted" : "declined";

    const outcome = await this.db.transaction(async (tx) => {
      const now = new Date();
      let autoDeclined: DeclinedBud[] = [];

      if (bidStatus === "accepted") {
        // First, so the UserJersey row lock orders two accepts on one jersey: the second
        // then finds its Bud declined below and gets a 400.
        await tx
          .update(userJersey)
          .set({ biddingEnabled: false, updatedAt: now })
          .where(eq(userJersey.id, userJerseyId));
      }

      const [answered] = await tx
        .update(conversationMessage)
        .set({ bidStatus })
        .where(
          and(eq(conversationMessage.id, messageId), eq(conversationMessage.bidStatus, "pending")),
        )
        .returning({
          bidAmountDkk: conversationMessage.bidAmountDkk,
          jerseyClubId: conversationMessage.jerseyClubId,
          jerseyNationalTeamId: conversationMessage.jerseyNationalTeamId,
          jerseySeasonId: conversationMessage.jerseySeasonId,
          jerseyType: conversationMessage.jerseyType,
          jerseySize: conversationMessage.jerseySize,
        });

      if (!answered) {
        throw new BadRequestException("Bid is not pending");
      }

      const touchedConversationIds = [conversationId];

      if (bidStatus === "accepted") {
        const declined = await declineOtherPendingBudsOnUserJersey(tx, userJerseyId, messageId);
        // One line per Conversation, even if a race left two pending Buds of one bidder.
        const goneByConversation = new Map(declined.map((bud) => [bud.conversationId, bud]));
        autoDeclined = [...goneByConversation.values()];
        const snapshot = {
          userJerseyId,
          jerseyClubId: answered.jerseyClubId,
          jerseyNationalTeamId: answered.jerseyNationalTeamId,
          jerseySeasonId: answered.jerseySeasonId,
          jerseyType: answered.jerseyType,
          jerseySize: answered.jerseySize,
        };

        await tx.insert(conversationMessage).values([
          {
            conversationId,
            senderId: userId,
            kind: "system",
            systemReason: "bid_accepted",
            bidAmountDkk: answered.bidAmountDkk,
            ...snapshot,
          },
          // A declined bidder sees their own amount, never the accepted one.
          ...[...goneByConversation.values()].map((bud) => ({
            conversationId: bud.conversationId,
            senderId: userId,
            kind: "system" as const,
            systemReason: "jersey_gone" as const,
            bidAmountDkk: bud.bidAmountDkk,
            ...snapshot,
          })),
        ]);

        touchedConversationIds.push(...goneByConversation.keys());

        // A new message brings a hidden Conversation back for its participants.
        await tx
          .update(conversationParticipant)
          .set({ hiddenAt: null })
          .where(inArray(conversationParticipant.conversationId, touchedConversationIds));
      }

      await tx
        .update(conversation)
        .set({ updatedAt: now })
        .where(inArray(conversation.id, touchedConversationIds));

      return { answered, autoDeclined };
    });

    // After the commit, so no row lock is held while a mail is sent.
    const jersey = {
      id: userJerseyId,
      clubId: outcome.answered.jerseyClubId,
      nationalTeamId: outcome.answered.jerseyNationalTeamId,
      seasonId: outcome.answered.jerseySeasonId,
      type: outcome.answered.jerseyType,
    };
    const amountDkk = outcome.answered.bidAmountDkk;
    await this.mailBidder({
      bidderId: messageRow.senderId,
      ownerId: userId,
      jersey,
      amountDkk,
      conversationId,
      messageId,
      accepted: bidStatus === "accepted",
    });
    await this.mailBidders(outcome.autoDeclined, userId, jersey, "went-to-another");

    return collectionRespondBidResponseSchema.parse({ bidStatus });
  }

  /** Runs notification work after an action has committed. It never fails the action. */
  private async afterCommit(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      // The error name alone: nothing of the notification or its people reaches the log.
      const name = error instanceof Error ? error.name : "unknown error";
      this.logger.warn(`A notification was not prepared (${name}).`);
    }
  }

  /** The jersey as a bid mail shows it. Undefined when its facts cannot be read, so no mail goes out. */
  private async loadBidMailJersey(
    jersey: BidMailJersey,
    withPhoto: boolean,
  ): Promise<{ club: string; meta: string; photoUrl?: string } | undefined> {
    if (!jersey.seasonId || !jersey.type) {
      return undefined;
    }
    const [seasonRow] = await this.db
      .select({ label: season.label })
      .from(season)
      .where(eq(season.id, jersey.seasonId))
      .limit(1);
    const { clubLabels, nationalTeamLabels } = await this.loadSideLabels([jersey], "da");
    const side = discoverJerseySideFromLabels(jersey, clubLabels, nationalTeamLabels);
    if (!seasonRow || !side) {
      return undefined;
    }
    // The mail needs the photo as an absolute URL on the API: a mail client has no base to resolve against.
    const thumbUrl = withPhoto
      ? (await this.loadMessageJerseysLive([jersey.id])).get(jersey.id)?.thumbUrl
      : undefined;
    return {
      club: side.clubLabel,
      meta: `${KIT_TYPE_LABELS_DA[jersey.type]} · ${seasonRow.label}`,
      ...(thumbUrl ? { photoUrl: `${requireBetterAuthUrl()}${thumbUrl}` } : {}),
    };
  }

  private async loadMailPerson(userId: string) {
    const [person] = await this.db
      .select({ handle: user.handle, city: user.city, showCity: user.showCity })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    return person;
  }

  /** Mail 05: a new Bud, to the owner of the jersey. */
  private async mailOwnerOfBid(input: {
    bidderId: string;
    ownerId: string;
    jersey: BidMailJersey;
    amountDkk: number;
    conversationId: string;
    messageId: string;
  }): Promise<void> {
    await this.afterCommit(async () => {
      const [facts, bidder] = await Promise.all([
        this.loadBidMailJersey(input.jersey, true),
        this.loadMailPerson(input.bidderId),
      ]);
      if (!facts || !bidder) {
        return;
      }
      await this.notifyService.notifyCollector(
        {
          kind: "bid-new",
          data: {
            ...facts,
            amountDkk: input.amountDkk,
            bidderHandle: bidder.handle,
            ...(bidder.showCity && bidder.city ? { bidderCity: bidder.city } : {}),
            conversationId: input.conversationId,
            messageId: input.messageId,
          },
        },
        { recipientId: input.ownerId, peerId: input.bidderId },
      );
      await this.pushGate.send({
        kind: "bid-new",
        recipientId: input.ownerId,
        actorId: input.bidderId,
        actorHandle: bidder.handle,
        club: facts.club,
        meta: facts.meta,
        conversationId: input.conversationId,
        messageId: input.messageId,
      });
    });
  }

  /** Mail 06 or 07: the owner answered a Bud, to its bidder. */
  private async mailBidder(input: {
    bidderId: string;
    ownerId: string;
    jersey: BidMailJersey;
    amountDkk: number | null;
    conversationId: string;
    messageId: string;
    accepted: boolean;
  }): Promise<void> {
    await this.afterCommit(async () => {
      if (input.amountDkk === null) {
        return;
      }
      const [facts, owner] = await Promise.all([
        this.loadBidMailJersey(input.jersey, true),
        this.loadMailPerson(input.ownerId),
      ]);
      if (!facts || !owner) {
        return;
      }
      const common = { ...facts, amountDkk: input.amountDkk, ownerHandle: owner.handle };
      await this.notifyService.notifyCollector(
        input.accepted
          ? {
              kind: "bid-accepted",
              data: { ...common, conversationId: input.conversationId },
            }
          : {
              kind: "bid-declined",
              data: { ...common, reason: "declined", userJerseyId: input.jersey.id },
            },
        { recipientId: input.bidderId, peerId: input.ownerId },
      );
      const answered = {
        recipientId: input.bidderId,
        actorId: input.ownerId,
        actorHandle: owner.handle,
        club: facts.club,
        meta: facts.meta,
        conversationId: input.conversationId,
        messageId: input.messageId,
      };
      await this.pushGate.send(
        input.accepted
          ? { ...answered, kind: "bid-accepted" }
          : { ...answered, kind: "bid-declined", reason: "declined", jerseyId: input.jersey.id },
      );
    });
  }

  /** Mail 07, the variant without a button: Buds declined though their owner never answered them. */
  private async mailBidders(
    declined: DeclinedBud[],
    ownerId: string,
    jersey: BidMailJersey,
    reason: "went-to-another" | "jersey-deleted",
  ): Promise<void> {
    if (declined.length === 0) {
      return;
    }
    await this.afterCommit(async () => {
      const [facts, owner] = await Promise.all([
        // A deleted jersey's photo bytes are gone, so its mail has none.
        this.loadBidMailJersey(jersey, reason === "went-to-another"),
        this.loadMailPerson(ownerId),
      ]);
      if (!facts || !owner) {
        return;
      }
      for (const bud of declined) {
        if (bud.bidAmountDkk === null) {
          continue;
        }
        await this.notifyService.notifyCollector(
          {
            kind: "bid-declined",
            data: { ...facts, amountDkk: bud.bidAmountDkk, ownerHandle: owner.handle, reason },
          },
          { recipientId: bud.senderId, peerId: ownerId },
        );
        await this.pushGate.send({
          kind: "bid-declined",
          recipientId: bud.senderId,
          actorId: ownerId,
          actorHandle: owner.handle,
          club: facts.club,
          meta: facts.meta,
          conversationId: bud.conversationId,
          messageId: bud.messageId,
          jerseyId: jersey.id,
          reason,
        });
      }
    });
  }

  async saveJersey(
    userId: string,
    rawBody: unknown,
    _locale: LabelLocale = "da",
  ): Promise<CollectionSaveResponse> {
    const parsed = collectionSaveRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const body = parsed.data;

    const photoValidationError = validateJerseyPhotos(body.photos);
    if (photoValidationError) {
      throw new BadRequestException({ code: photoValidationError });
    }

    if (body.draftId) {
      const existing = await this.findJerseyByDraft(userId, body.draftId);
      if (existing) {
        return collectionSaveResponseSchema.parse({ jersey: existing });
      }
    }

    const side = await resolveCatalogJerseySide(this.db, {
      clubId: body.clubId,
      nationalTeamId: body.nationalTeamId,
    });
    await assertSeasonLinkedToSide(this.db, side, body.seasonId);

    await this.assertOptionalPlayerScoped(side, body.seasonId, body.playerId);
    await this.assertOptionalPatchesScoped(body.seasonId, body.patchIds);

    // KIT-379: decode and put every photo object before any row exists, then write the
    // UserJersey, its photos, patches and draft link in one transaction. A failure at any
    // step leaves no UserJersey without photos behind.
    const jerseyId = crypto.randomUUID();
    const storedPhotos = await this.putSavePhotoObjects(userId, jerseyId, body.photos);

    try {
      await this.db.transaction(async (tx) => {
        const [owner] = await tx
          .select({ newJerseysPrivate: user.newJerseysPrivate })
          .from(user)
          .where(eq(user.id, userId));

        await tx.insert(userJersey).values({
          private: owner?.newJerseysPrivate ?? false,
          id: jerseyId,
          userId,
          clubId: side.clubId,
          nationalTeamId: side.nationalTeamId,
          seasonId: body.seasonId,
          playerId: body.playerId ?? null,
          catalogKitId: body.catalogKitId ?? null,
          type: body.type,
          size: body.size,
          condition: body.condition,
          draftId: body.draftId ?? null,
        });

        if (body.patchIds?.length) {
          await tx.insert(userJerseyPatch).values(
            body.patchIds.map((patchId) => ({
              userJerseyId: jerseyId,
              patchId,
            })),
          );
        }

        await tx.insert(userJerseyPhoto).values(
          storedPhotos.map((stored) => ({
            id: stored.photoId,
            userJerseyId: jerseyId,
            objectKey: stored.objectKey,
            role: stored.photo.role,
            source: stored.photo.source,
            label: stored.photo.role === "other" ? stored.photo.label?.trim() || null : null,
            ocrStatus: "none" as const,
          })),
        );

        if (body.draftId) {
          await tx
            .insert(jerseyDraft)
            .values({
              id: body.draftId,
              userId,
              userJerseyId: jerseyId,
            })
            .onConflictDoUpdate({
              target: jerseyDraft.id,
              set: {
                userJerseyId: jerseyId,
                updatedAt: new Date(),
              },
            });
        }
      });
    } catch (error) {
      await this.deleteOrphanedPhotoObjects(storedPhotos.map((stored) => stored.objectKey));
      throw error;
    }

    for (const stored of storedPhotos) {
      this.photoDerivativeQueueService.enqueue(this.objectStore, {
        userId,
        jerseyId,
        photoId: stored.photoId,
        role: stored.photo.role,
        sourceObjectKey: stored.objectKey,
      });
    }

    const firstPhoto = storedPhotos[0];
    let effectiveVisionJobId = body.visionJobId ?? null;
    const shouldEnqueueVision =
      firstPhoto &&
      !effectiveVisionJobId &&
      !(body.draftId && (await this.visionService.findActiveJobForDraft(userId, body.draftId)));

    if (shouldEnqueueVision) {
      const allowed = await this.billingService.canEnqueueIdentityVision(userId, body.draftId);
      if (allowed) {
        effectiveVisionJobId = await this.visionQueueService.enqueueFromSave(
          userId,
          firstPhoto.bytes,
          body.draftId,
        );
      }
    }

    if (effectiveVisionJobId) {
      await this.visionService.reconcileUserActionAtSave(
        userId,
        effectiveVisionJobId,
        jerseyId,
        body.clubId,
        body.nationalTeamId,
        body.seasonId,
        body.type,
      );
      try {
        await this.visionService.persistVisionLabelAtSave(userId, effectiveVisionJobId, jerseyId, {
          clubId: body.clubId,
          nationalTeamId: body.nationalTeamId,
          seasonId: body.seasonId,
          type: body.type,
          catalogKitId: body.catalogKitId,
          playerId: body.playerId,
          patchId: body.patchIds?.[0],
        });
      } catch (error) {
        this.logger.error(
          "Vision label persist failed after UserJersey commit",
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    this.matchQueueService.enqueueForJersey(jerseyId, userId);

    return collectionSaveResponseSchema.parse({
      jersey: await this.loadOwnJerseyOrThrow(userId, jerseyId),
      visionJobId: effectiveVisionJobId ?? undefined,
    });
  }

  async getShowcasePhotoBytes(
    photoId: string,
    variant?: CollectionPhotoVariantQuery,
  ): Promise<Uint8Array> {
    const [row] = await this.db
      .select({
        objectKey: userJerseyPhoto.objectKey,
        private: userJersey.private,
        jerseyUserId: userJersey.userId,
      })
      .from(userJerseyPhoto)
      .innerJoin(userJersey, eq(userJerseyPhoto.userJerseyId, userJersey.id))
      .where(eq(userJerseyPhoto.id, photoId))
      .limit(1);

    if (!row || row.private) {
      throw new NotFoundException("Photo not found");
    }

    if (!row.objectKey.startsWith(`user/${row.jerseyUserId}/`)) {
      throw new NotFoundException("Photo not found");
    }

    const bytes = await resolveStoredPhotoBytes(this.objectStore, row.objectKey, variant);
    if (!bytes) {
      throw new NotFoundException("Photo bytes missing");
    }

    return bytes;
  }

  async uploadPhotoOriginal(userId: string, photoId: string, rawBody: unknown): Promise<void> {
    const body = collectionPhotoOriginalUploadSchema.parse(rawBody);

    const [row] = await this.db
      .select({
        objectKey: userJerseyPhoto.objectKey,
        role: userJerseyPhoto.role,
        jerseyUserId: userJersey.userId,
        jerseyId: userJersey.id,
      })
      .from(userJerseyPhoto)
      .innerJoin(userJersey, eq(userJerseyPhoto.userJerseyId, userJersey.id))
      .where(eq(userJerseyPhoto.id, photoId))
      .limit(1);

    if (!row || row.jerseyUserId !== userId) {
      throw new NotFoundException("Photo not found");
    }

    const bytes = decodeBase64Photo(body.contentBase64, maxOriginalPhotoBytesForRole(row.role));

    const prefix = photoPrefixFromStoredObjectKey(row.objectKey);
    if (!prefix) {
      throw new InternalServerErrorException("Invalid photo object key");
    }

    const keys = derivativeKeysForPhoto(userId, row.jerseyId, photoId);
    await storeGpsStrippedOriginal(this.objectStore, keys.original, bytes);

    this.photoDerivativeQueueService.enqueue(this.objectStore, {
      userId,
      jerseyId: row.jerseyId,
      photoId,
      role: row.role,
      sourceObjectKey: keys.original,
    });
  }

  async getPhotoBytes(
    userId: string,
    photoId: string,
    variant?: CollectionPhotoVariantQuery,
  ): Promise<Uint8Array> {
    const [row] = await this.db
      .select({
        objectKey: userJerseyPhoto.objectKey,
        jerseyUserId: userJersey.userId,
        jerseyId: userJersey.id,
        biddingEnabled: userJersey.biddingEnabled,
        private: userJersey.private,
      })
      .from(userJerseyPhoto)
      .innerJoin(userJersey, eq(userJerseyPhoto.userJerseyId, userJersey.id))
      .where(eq(userJerseyPhoto.id, photoId))
      .limit(1);

    if (!row) {
      throw new NotFoundException("Photo not found");
    }

    const isOwner = row.jerseyUserId === userId;
    if (!isOwner && row.private) {
      throw new NotFoundException("Photo not found");
    }

    const isPeerBidTarget = !isOwner && row.biddingEnabled;
    let isFavoriteCollector = false;

    if (!isOwner && !isPeerBidTarget) {
      const [favorite] = await this.db
        .select({ id: userJerseyFavorite.id })
        .from(userJerseyFavorite)
        .where(
          and(
            eq(userJerseyFavorite.collectorId, userId),
            eq(userJerseyFavorite.userJerseyId, row.jerseyId),
          ),
        )
        .limit(1);
      isFavoriteCollector = Boolean(favorite);
    }

    if (!isOwner && !isPeerBidTarget && !isFavoriteCollector) {
      throw new NotFoundException("Photo not found");
    }

    if (isOwner && !row.objectKey.startsWith(`user/${userId}/`)) {
      throw new NotFoundException("Photo not found");
    }

    if (
      (isPeerBidTarget || isFavoriteCollector) &&
      !row.objectKey.startsWith(`user/${row.jerseyUserId}/`)
    ) {
      throw new NotFoundException("Photo not found");
    }

    const bytes = await resolveStoredPhotoBytes(this.objectStore, row.objectKey, variant);
    if (!bytes) {
      throw new NotFoundException("Photo bytes missing");
    }

    return bytes;
  }

  private async findJerseyByDraft(
    userId: string,
    draftId: string,
  ): Promise<CollectionJersey | null> {
    const [draft] = await this.db
      .select({
        userJerseyId: jerseyDraft.userJerseyId,
      })
      .from(jerseyDraft)
      .where(and(eq(jerseyDraft.id, draftId), eq(jerseyDraft.userId, userId)))
      .limit(1);

    if (!draft?.userJerseyId) {
      return null;
    }

    const jerseys = await this.listJerseys(userId);
    return (
      jerseys.jerseys.find((jersey: CollectionJersey) => jersey.id === draft.userJerseyId) ?? null
    );
  }

  private async resolveCatalogDrillTitle(
    kind: "club" | "national_team" | "player" | "kit",
    entityId: string,
    locale: LabelLocale,
  ): Promise<string | undefined> {
    if (kind === "club") {
      const [clubRow] = await this.db
        .select({ id: club.id })
        .from(club)
        .where(eq(club.id, entityId))
        .limit(1);
      if (!clubRow) {
        return undefined;
      }
      return (await this.resolveEntityLabels("club", [entityId], locale)).get(entityId);
    }

    if (kind === "national_team") {
      const [nationalTeamRow] = await this.db
        .select({ id: nationalTeam.id })
        .from(nationalTeam)
        .where(eq(nationalTeam.id, entityId))
        .limit(1);
      if (!nationalTeamRow) {
        return undefined;
      }
      return (await this.resolveEntityLabels("national_team", [entityId], locale)).get(entityId);
    }

    if (kind === "player") {
      const [playerRow] = await this.db
        .select({ id: player.id })
        .from(player)
        .where(eq(player.id, entityId))
        .limit(1);
      if (!playerRow) {
        return undefined;
      }
      return (await this.resolveEntityLabels("player", [entityId], locale)).get(entityId);
    }

    const [kitRow] = await this.db
      .select({
        id: kit.id,
        clubId: kit.clubId,
        nationalTeamId: kit.nationalTeamId,
        type: kit.type,
        seasonLabel: season.label,
      })
      .from(kit)
      .innerJoin(season, eq(kit.seasonId, season.id))
      .where(eq(kit.id, entityId))
      .limit(1);
    if (!kitRow) {
      return undefined;
    }
    const sideLabel = kitRow.clubId
      ? (await this.resolveEntityLabels("club", [kitRow.clubId], locale)).get(kitRow.clubId)
      : kitRow.nationalTeamId
        ? (await this.resolveEntityLabels("national_team", [kitRow.nationalTeamId], locale)).get(
            kitRow.nationalTeamId,
          )
        : undefined;
    if (!sideLabel) {
      return undefined;
    }
    return `${sideLabel} ${kitRow.seasonLabel} ${KIT_TYPE_LABELS_DA[kitRow.type]}`;
  }

  private async loadSideLabels(
    rows: Array<{ clubId: string | null; nationalTeamId?: string | null }>,
    locale: LabelLocale,
  ): Promise<{ clubLabels: Map<string, string>; nationalTeamLabels: Map<string, string> }> {
    const [clubLabels, nationalTeamLabels] = await Promise.all([
      this.resolveEntityLabels("club", uniqueNonNullIds(rows.map((row) => row.clubId)), locale),
      this.resolveEntityLabels(
        "national_team",
        uniqueNonNullIds(rows.map((row) => row.nationalTeamId)),
        locale,
      ),
    ]);
    return { clubLabels, nationalTeamLabels };
  }

  private async resolveEntityLabels(
    entityType: "country" | "league" | "club" | "national_team" | "player" | "patch",
    entityIds: string[],
    locale: LabelLocale,
  ): Promise<Map<string, string>> {
    if (entityIds.length === 0) {
      return new Map();
    }

    const rows = await this.db
      .select({
        entityId: catalogLabel.entityId,
        label: catalogLabel.text,
        locale: catalogLabel.locale,
        kind: catalogLabel.kind,
      })
      .from(catalogLabel)
      .where(
        and(eq(catalogLabel.entityType, entityType), inArray(catalogLabel.entityId, entityIds)),
      );

    const labels = new Map<string, string>();

    for (const entityId of entityIds) {
      const entityLabels = rows.filter((row) => row.entityId === entityId && row.label);
      const resolved =
        entityLabels.find((row) => row.locale === locale && row.kind === "label")?.label ??
        entityLabels.find((row) => row.locale === "mul" && row.kind === "label")?.label ??
        entityLabels.find((row) => row.locale === "en" && row.kind === "label")?.label;

      if (resolved) {
        labels.set(entityId, resolved);
      }
    }

    return labels;
  }

  private async resolveEntitySearchTexts(
    entityType: "country" | "league" | "club" | "national_team" | "player",
    entityIds: string[],
  ): Promise<Map<string, string[]>> {
    if (entityIds.length === 0) {
      return new Map();
    }

    const rows = await this.db
      .select({
        entityId: catalogLabel.entityId,
        text: catalogLabel.text,
      })
      .from(catalogLabel)
      .where(
        and(eq(catalogLabel.entityType, entityType), inArray(catalogLabel.entityId, entityIds)),
      );

    const texts = new Map<string, string[]>();
    for (const row of rows) {
      if (!row.text) {
        continue;
      }
      const existing = texts.get(row.entityId) ?? [];
      existing.push(row.text);
      texts.set(row.entityId, existing);
    }

    return texts;
  }

  private async loadSquadPlayersForScopes(
    scopes: Array<
      | { kind: "club"; clubId: string; seasonId: string }
      | { kind: "national_team"; nationalTeamId: string; seasonId: string }
    >,
    locale: LabelLocale,
  ): Promise<Map<string, CollectionJersey["squadPlayers"]>> {
    const playersByScope = new Map<string, CollectionJersey["squadPlayers"]>();

    if (scopes.length === 0) {
      return playersByScope;
    }

    const clubScopes = scopes.filter(
      (scope): scope is { kind: "club"; clubId: string; seasonId: string } => scope.kind === "club",
    );
    const nationalTeamScopes = scopes.filter(
      (scope): scope is { kind: "national_team"; nationalTeamId: string; seasonId: string } =>
        scope.kind === "national_team",
    );

    const resolvePlayers = (
      scopeRows: Array<{
        playerId: string;
        label: string | null;
        labelLocale: string | null;
        labelKind: string | null;
      }>,
    ): CollectionJersey["squadPlayers"] => {
      const playerIds = [...new Set(scopeRows.map((row) => row.playerId))];
      const squadPlayers: CollectionJersey["squadPlayers"] = [];
      for (const playerId of playerIds) {
        const playerLabels = scopeRows.filter((row) => row.playerId === playerId && row.label);
        const resolved =
          playerLabels.find((row) => row.labelLocale === locale && row.labelKind === "label")
            ?.label ??
          playerLabels.find((row) => row.labelLocale === "mul" && row.labelKind === "label")
            ?.label ??
          playerLabels.find((row) => row.labelLocale === "en" && row.labelKind === "label")?.label;
        if (resolved) {
          squadPlayers.push({ id: playerId, label: resolved });
        }
      }
      squadPlayers.sort((left, right) => left.label.localeCompare(right.label, "da"));
      return squadPlayers;
    };

    if (clubScopes.length > 0) {
      const scopeConditions = clubScopes.map((scope) =>
        and(
          eq(playerClubSeason.clubId, scope.clubId),
          eq(playerClubSeason.seasonId, scope.seasonId),
        ),
      );
      const rows = await this.db
        .select({
          playerId: playerClubSeason.playerId,
          clubId: playerClubSeason.clubId,
          seasonId: playerClubSeason.seasonId,
          label: catalogLabel.text,
          labelLocale: catalogLabel.locale,
          labelKind: catalogLabel.kind,
        })
        .from(playerClubSeason)
        .leftJoin(
          catalogLabel,
          and(
            eq(catalogLabel.entityType, "player"),
            eq(catalogLabel.entityId, playerClubSeason.playerId),
          ),
        )
        .where(scopeConditions.length === 1 ? scopeConditions[0]! : or(...scopeConditions));

      for (const scope of clubScopes) {
        playersByScope.set(
          `club:${scope.clubId}:${scope.seasonId}`,
          resolvePlayers(
            rows.filter((row) => row.clubId === scope.clubId && row.seasonId === scope.seasonId),
          ),
        );
      }
    }

    if (nationalTeamScopes.length > 0) {
      const scopeConditions = nationalTeamScopes.map((scope) =>
        and(
          eq(playerNationalTeamSeason.nationalTeamId, scope.nationalTeamId),
          eq(playerNationalTeamSeason.seasonId, scope.seasonId),
        ),
      );
      const rows = await this.db
        .select({
          playerId: playerNationalTeamSeason.playerId,
          nationalTeamId: playerNationalTeamSeason.nationalTeamId,
          seasonId: playerNationalTeamSeason.seasonId,
          label: catalogLabel.text,
          labelLocale: catalogLabel.locale,
          labelKind: catalogLabel.kind,
        })
        .from(playerNationalTeamSeason)
        .leftJoin(
          catalogLabel,
          and(
            eq(catalogLabel.entityType, "player"),
            eq(catalogLabel.entityId, playerNationalTeamSeason.playerId),
          ),
        )
        .where(scopeConditions.length === 1 ? scopeConditions[0]! : or(...scopeConditions));

      for (const scope of nationalTeamScopes) {
        playersByScope.set(
          `nt:${scope.nationalTeamId}:${scope.seasonId}`,
          resolvePlayers(
            rows.filter(
              (row) =>
                row.nationalTeamId === scope.nationalTeamId && row.seasonId === scope.seasonId,
            ),
          ),
        );
      }
    }

    return playersByScope;
  }

  /** What the cards of a Club or NationalTeam page add to the grid's own facts. */
  private async addDiscoverCards<Jersey extends { id: string }>(
    jerseys: Jersey[],
    rows: Array<{
      id: string;
      clubId: string | null;
      nationalTeamId: string | null;
      seasonId: string;
      playerId: string | null;
      biddingEnabled: boolean;
      ownerCity: string | null;
      ownerShowCity: boolean;
      ownerCountryId: string | null;
    }>,
    locale: LabelLocale,
  ) {
    const [playerFieldsByJersey, countryLabels] = await Promise.all([
      this.loadPlayerFieldsForJerseys(rows, locale),
      this.resolveEntityLabels(
        "country",
        uniqueNonNullIds(rows.map((row) => row.ownerCountryId)),
        locale,
      ),
    ]);
    const rowById = new Map(rows.map((row) => [row.id, row]));

    return jerseys.flatMap((jersey) => {
      const row = rowById.get(jersey.id);
      if (!row) {
        return [];
      }
      const playerFields = playerFieldsByJersey.get(row.id);
      const country = row.ownerCountryId ? countryLabels.get(row.ownerCountryId) : undefined;
      return [
        {
          ...jersey,
          card: {
            openForBid: row.biddingEnabled,
            playerLabel: playerFields?.label ?? null,
            playerNumber: playerFields?.number ?? null,
            // Vis by: the city only when its owner shows it, else the country.
            ownerLocation: (row.ownerShowCity && row.ownerCity) || country || null,
          },
        },
      ];
    });
  }

  private async decorateDiscoverJerseys(
    rows: Array<{
      id: string;
      clubId: string | null;
      nationalTeamId: string | null;
      seasonId: string;
      type: CollectionDiscoverJerseys["jerseys"][number]["type"];
      size: CollectionDiscoverJerseys["jerseys"][number]["size"];
      seasonLabel: string;
      ownerHandle: string;
    }>,
    locale: LabelLocale,
  ) {
    const clubIds = uniqueNonNullIds(rows.map((row) => row.clubId));
    const nationalTeamIds = uniqueNonNullIds(rows.map((row) => row.nationalTeamId));
    const [clubLabels, nationalTeamLabels, photosByJersey] = await Promise.all([
      this.resolveEntityLabels("club", clubIds, locale),
      this.resolveEntityLabels("national_team", nationalTeamIds, locale),
      this.loadPhotosForJerseys(rows.map((row) => row.id)),
    ]);

    return rows.flatMap((row) => {
      const side = discoverJerseySideFromLabels(row, clubLabels, nationalTeamLabels);
      const photos = photosByJersey.get(row.id);
      if (!side || !photos || photos.length === 0) {
        return [];
      }
      return [
        {
          id: row.id,
          ...side,
          seasonId: row.seasonId,
          type: row.type,
          size: row.size,
          seasonLabel: row.seasonLabel,
          ownerHandle: row.ownerHandle,
          photos,
        },
      ];
    });
  }

  /**
   * Live state of the UserJerseys messages are about, for those that exist and are not private.
   * The thumb uses the showcase scope: it serves any non-private jersey to either Collector,
   * also once bidding is off.
   */
  private async loadMessageJerseysLive(jerseyIds: string[]) {
    const live = new Map<string, MessageJerseyLive>();
    if (jerseyIds.length === 0) {
      return live;
    }

    const [rows, photosByJersey] = await Promise.all([
      this.db
        .select({ id: userJersey.id, biddingEnabled: userJersey.biddingEnabled })
        .from(userJersey)
        .where(and(inArray(userJersey.id, jerseyIds), eq(userJersey.private, false))),
      this.loadPhotosForJerseys(jerseyIds, "showcase"),
    ]);

    for (const row of rows) {
      live.set(row.id, {
        thumbUrl: photosByJersey.get(row.id)?.[0]?.photoUrl ?? null,
        openForBid: row.biddingEnabled,
      });
    }
    return live;
  }

  private async loadPhotosForJerseys(
    jerseyIds: string[],
    photoUrlScope: "collection" | "showcase" = "collection",
  ) {
    const photosByJersey = new Map<string, CollectionJersey["photos"]>();

    if (jerseyIds.length === 0) {
      return photosByJersey;
    }

    const photoRows = await this.db
      .select({
        id: userJerseyPhoto.id,
        userJerseyId: userJerseyPhoto.userJerseyId,
        objectKey: userJerseyPhoto.objectKey,
        role: userJerseyPhoto.role,
        source: userJerseyPhoto.source,
        label: userJerseyPhoto.label,
        ocrStatus: userJerseyPhoto.ocrStatus,
      })
      .from(userJerseyPhoto)
      .where(inArray(userJerseyPhoto.userJerseyId, jerseyIds))
      .orderBy(asc(userJerseyPhoto.createdAt));

    for (const row of photoRows) {
      if (!row.objectKey.startsWith("user/")) {
        continue;
      }

      const photo = {
        id: row.id,
        role: row.role,
        source: row.source,
        objectKey: row.objectKey,
        photoUrl:
          photoUrlScope === "showcase"
            ? `/v1/collection/showcase/photos/${row.id}`
            : `/v1/collection/photos/${row.id}`,
        ocrStatus: row.ocrStatus,
        ...(row.label ? { label: row.label } : {}),
      };

      const existing = photosByJersey.get(row.userJerseyId) ?? [];
      existing.push(photo);
      photosByJersey.set(row.userJerseyId, existing);
    }

    return photosByJersey;
  }

  /**
   * Decodes every Save photo first (so one bad photo puts nothing), then puts each object.
   * If a put fails, the objects already put are removed before the error is rethrown.
   * Rows are written by the caller, in one transaction, after this returns.
   */
  private async putSavePhotoObjects(
    userId: string,
    jerseyId: string,
    photos: CollectionSavePhoto[],
  ): Promise<
    { photo: CollectionSavePhoto; photoId: string; objectKey: string; bytes: Uint8Array }[]
  > {
    const decoded = photos.map((photo) => {
      const photoId = crypto.randomUUID();
      return {
        photo,
        photoId,
        objectKey: gridObjectKeyForNewPhoto(userId, jerseyId, photoId),
        bytes: decodeBase64Photo(photo.contentBase64, maxSavePhotoBytesForRole(photo.role)),
      };
    });

    const putKeys: string[] = [];
    try {
      for (const entry of decoded) {
        await this.objectStore.putObject(entry.objectKey, entry.bytes);
        putKeys.push(entry.objectKey);

        const exists = await this.objectStore.objectExists(entry.objectKey);
        if (!exists) {
          throw new BadRequestException(`Object store missing key after put: ${entry.objectKey}`);
        }
      }
    } catch (error) {
      await this.deleteOrphanedPhotoObjects(putKeys);
      throw error;
    }

    return decoded;
  }

  /**
   * Best-effort removal of photo objects whose Save never committed. No row points at them,
   * so a delete that fails only leaves unreachable bytes under a jersey prefix that does not
   * exist; it is logged and never masks the original Save error.
   */
  private async deleteOrphanedPhotoObjects(objectKeys: string[]): Promise<void> {
    for (const objectKey of objectKeys) {
      try {
        await this.objectStore.deleteObject(objectKey);
      } catch (error) {
        this.logger.warn(
          `Could not remove orphaned photo object ${objectKey} after a failed Save: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  private async assertOptionalPlayerScoped(
    side: Awaited<ReturnType<typeof resolveCatalogJerseySide>>,
    seasonId: string,
    playerId: string | null | undefined,
  ): Promise<void> {
    if (!playerId) {
      return;
    }

    const [playerRow] = await this.db
      .select({ id: player.id })
      .from(player)
      .where(eq(player.id, playerId))
      .limit(1);

    if (!playerRow) {
      throw new BadRequestException("playerId is not catalog truth");
    }

    if (side.kind === "club") {
      const [scopedRow] = await this.db
        .select({ id: playerClubSeason.id })
        .from(playerClubSeason)
        .where(
          and(
            eq(playerClubSeason.playerId, playerId),
            eq(playerClubSeason.clubId, side.clubId),
            eq(playerClubSeason.seasonId, seasonId),
          ),
        )
        .limit(1);

      if (!scopedRow) {
        throw new BadRequestException("playerId is not on this club season");
      }
      return;
    }

    const [scopedRow] = await this.db
      .select({ id: playerNationalTeamSeason.id })
      .from(playerNationalTeamSeason)
      .where(
        and(
          eq(playerNationalTeamSeason.playerId, playerId),
          eq(playerNationalTeamSeason.nationalTeamId, side.nationalTeamId),
          eq(playerNationalTeamSeason.seasonId, seasonId),
        ),
      )
      .limit(1);

    if (!scopedRow) {
      throw new BadRequestException("playerId is not on this national team season");
    }
  }

  private async assertOptionalPatchesScoped(
    seasonId: string,
    patchIds: string[] | undefined,
  ): Promise<void> {
    if (!patchIds?.length) {
      return;
    }

    const rows = await this.db
      .select({ id: patch.id })
      .from(patch)
      .where(and(inArray(patch.id, patchIds), eq(patch.seasonId, seasonId)));

    if (rows.length !== patchIds.length) {
      throw new BadRequestException("patchIds are not catalog truth for this season");
    }
  }

  private async loadPlayerFieldsForJerseys(
    rows: Array<{
      id: string;
      clubId: string | null;
      nationalTeamId?: string | null;
      seasonId: string;
      playerId: string | null;
    }>,
    locale: LabelLocale,
  ): Promise<Map<string, { label: string; number: string | null }>> {
    const playerIds = [
      ...new Set(rows.map((row) => row.playerId).filter((id): id is string => Boolean(id))),
    ];
    const fieldsByJersey = new Map<string, { label: string; number: string | null }>();

    if (playerIds.length === 0) {
      return fieldsByJersey;
    }

    const labels = await this.resolveEntityLabels("player", playerIds, locale);
    const [clubSquadRows, nationalTeamSquadRows] = await Promise.all([
      this.db
        .select({
          playerId: playerClubSeason.playerId,
          clubId: playerClubSeason.clubId,
          seasonId: playerClubSeason.seasonId,
          squadNumber: playerClubSeason.squadNumber,
        })
        .from(playerClubSeason)
        .where(inArray(playerClubSeason.playerId, playerIds)),
      this.db
        .select({
          playerId: playerNationalTeamSeason.playerId,
          nationalTeamId: playerNationalTeamSeason.nationalTeamId,
          seasonId: playerNationalTeamSeason.seasonId,
          squadNumber: playerNationalTeamSeason.squadNumber,
        })
        .from(playerNationalTeamSeason)
        .where(inArray(playerNationalTeamSeason.playerId, playerIds)),
    ]);

    for (const row of rows) {
      if (!row.playerId) {
        continue;
      }

      const label = labels.get(row.playerId);
      if (!label) {
        continue;
      }

      const squad = row.clubId
        ? clubSquadRows.find(
            (entry) =>
              entry.playerId === row.playerId &&
              entry.clubId === row.clubId &&
              entry.seasonId === row.seasonId,
          )
        : nationalTeamSquadRows.find(
            (entry) =>
              entry.playerId === row.playerId &&
              entry.nationalTeamId === row.nationalTeamId &&
              entry.seasonId === row.seasonId,
          );

      fieldsByJersey.set(row.id, {
        label,
        number: squad?.squadNumber ? String(squad.squadNumber) : null,
      });
    }

    return fieldsByJersey;
  }

  /**
   * Pending Buds from other collectors per owned jersey, by the Indbakke rule: the Conversation is
   * visible to the owner (not hidden) and the bidder is not a blocked peer. One query feeds the
   * count, the latest two bidders' initials, the latest Bud time and the single Conversation id.
   */
  private async loadUnansweredBidSummaries(
    ownerId: string,
    jerseyIds: string[],
  ): Promise<Map<string, UnansweredBidSummary>> {
    const summaryByJersey = new Map<string, UnansweredBidSummary>();

    if (jerseyIds.length === 0) {
      return summaryByJersey;
    }

    const blockedPeerIds = [...(await this.moderationService.getBlockedPeerIds(ownerId))];

    // A Bud carries its UserJersey on the message (one Conversation per pair, KIT-295).
    const rows = await this.db
      .select({
        userJerseyId: conversationMessage.userJerseyId,
        senderId: conversationMessage.senderId,
        senderHandle: user.handle,
        conversationId: conversationMessage.conversationId,
        createdAt: conversationMessage.createdAt,
      })
      .from(conversationMessage)
      .innerJoin(conversation, eq(conversationMessage.conversationId, conversation.id))
      .innerJoin(
        conversationParticipant,
        and(
          eq(conversationParticipant.conversationId, conversation.id),
          eq(conversationParticipant.userId, ownerId),
        ),
      )
      .innerJoin(user, eq(user.id, conversationMessage.senderId))
      .where(
        and(
          inArray(conversationMessage.userJerseyId, jerseyIds),
          eq(conversationMessage.kind, "bid"),
          eq(conversationMessage.bidStatus, "pending"),
          ne(conversationMessage.senderId, ownerId),
          sql`${conversationParticipant.hiddenAt} IS NULL`,
          blockedPeerIds.length > 0
            ? notInArray(conversationMessage.senderId, blockedPeerIds)
            : undefined,
        ),
      )
      .orderBy(desc(conversationMessage.createdAt));

    // Newest first: the first Bud per jersey sets latestAt, distinct senders fill the initials.
    const conversationIdsByJersey = new Map<string, Set<string>>();
    const sendersByJersey = new Map<string, Set<string>>();
    for (const row of rows) {
      if (!row.userJerseyId) {
        continue;
      }
      let summary = summaryByJersey.get(row.userJerseyId);
      if (!summary) {
        summary = {
          count: 0,
          latestAt: row.createdAt.toISOString(),
          bidderInitials: [],
          conversationId: null,
        };
        summaryByJersey.set(row.userJerseyId, summary);
        conversationIdsByJersey.set(row.userJerseyId, new Set());
        sendersByJersey.set(row.userJerseyId, new Set());
      }
      summary.count += 1;
      conversationIdsByJersey.get(row.userJerseyId)?.add(row.conversationId);
      const senders = sendersByJersey.get(row.userJerseyId);
      if (senders && !senders.has(row.senderId)) {
        senders.add(row.senderId);
        if (summary.bidderInitials.length < 2) {
          summary.bidderInitials.push(handleInitial(row.senderHandle));
        }
      }
    }

    for (const [jerseyId, summary] of summaryByJersey) {
      const conversationIds = conversationIdsByJersey.get(jerseyId);
      const senders = sendersByJersey.get(jerseyId);
      if (senders?.size === 1 && conversationIds?.size === 1) {
        summary.conversationId = [...conversationIds][0] ?? null;
      }
    }

    return summaryByJersey;
  }

  private async loadPatchesForJerseys(
    jerseyIds: string[],
    locale: LabelLocale,
  ): Promise<Map<string, NonNullable<CollectionJersey["patches"]>>> {
    const patchesByJersey = new Map<string, NonNullable<CollectionJersey["patches"]>>();

    if (jerseyIds.length === 0) {
      return patchesByJersey;
    }

    const rows = await this.db
      .select({
        userJerseyId: userJerseyPatch.userJerseyId,
        patchId: userJerseyPatch.patchId,
      })
      .from(userJerseyPatch)
      .where(inArray(userJerseyPatch.userJerseyId, jerseyIds));

    const patchIds = [...new Set(rows.map((row) => row.patchId))];
    const labels = await this.resolveEntityLabels("patch", patchIds, locale);

    for (const jerseyId of jerseyIds) {
      const jerseyPatches = rows
        .filter((row) => row.userJerseyId === jerseyId)
        .flatMap((row) => {
          const label = labels.get(row.patchId);
          return label ? [{ id: row.patchId, label }] : [];
        });
      patchesByJersey.set(jerseyId, jerseyPatches);
    }

    return patchesByJersey;
  }
}
