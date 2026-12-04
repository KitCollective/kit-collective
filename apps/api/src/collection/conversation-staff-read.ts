import type { AdminConversationQuery } from "@kit/api-contract";
import type { Db } from "@kit/db";
import {
  conversation,
  conversationMessage,
  moderationReport,
  season,
  user,
  userJersey,
} from "@kit/db";
import type { KitType } from "@kit/domain";
import { and, count, desc, eq, exists, ilike, inArray, isNotNull, not, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { containsPattern } from "../admin/like-pattern.js";

/**
 * What Staff may know about a Conversation without reading it (ADR-0075 proposed): who, which
 * UserJersey, the Bids, counts and reports. Nothing here selects `body` or `image_object_key`.
 */

const lower = alias(user, "conversation_lower");
const upper = alias(user, "conversation_upper");
const reporter = alias(user, "conversation_reporter");

export type StaffConversationCollector = { id: string; email: string; handle: string | null };

/** A jersey as the message about it saw it; the side is named by the caller. */
export type StaffConversationJersey = {
  id: string | null;
  ownerId: string | null;
  clubId: string | null;
  nationalTeamId: string | null;
  seasonLabel: string;
  type: KitType;
};

export type StaffConversationBid = {
  id: string;
  senderId: string;
  amountDkk: number;
  status: "pending" | "accepted" | "declined";
  createdAt: string;
  userJersey: StaffConversationJersey;
};

export type StaffConversationRow = {
  id: string;
  collectors: [StaffConversationCollector, StaffConversationCollector];
  userJersey: StaffConversationJersey | null;
  latestBid: StaffConversationBid | null;
  messageCount: number;
  reported: boolean;
  lastActivityAt: string;
};

export type StaffConversationDrill = {
  id: string;
  collectors: [StaffConversationCollector, StaffConversationCollector];
  createdAt: string;
  lastActivityAt: string;
  messageCount: number;
  bids: StaffConversationBid[];
  reports: Array<{
    id: string;
    createdAt: string;
    status: "open" | "actioned" | "dismissed";
    reporterHandle: string | null;
  }>;
};

const head = {
  id: conversation.id,
  createdAt: conversation.createdAt,
  updatedAt: conversation.updatedAt,
  lowerId: lower.id,
  lowerEmail: lower.email,
  lowerHandle: lower.handle,
  upperId: upper.id,
  upperEmail: upper.email,
  upperHandle: upper.handle,
};

const jerseyColumns = {
  conversationId: conversationMessage.conversationId,
  userJerseyId: conversationMessage.userJerseyId,
  ownerId: userJersey.userId,
  clubId: conversationMessage.jerseyClubId,
  nationalTeamId: conversationMessage.jerseyNationalTeamId,
  seasonLabel: season.label,
  type: conversationMessage.jerseyType,
};

type HeadRow = {
  lowerId: string;
  lowerEmail: string;
  lowerHandle: string | null;
  upperId: string;
  upperEmail: string;
  upperHandle: string | null;
};

function collectorsOf(row: HeadRow): [StaffConversationCollector, StaffConversationCollector] {
  return [
    { id: row.lowerId, email: row.lowerEmail, handle: row.lowerHandle },
    { id: row.upperId, email: row.upperEmail, handle: row.upperHandle },
  ];
}

function jerseyOf(row: {
  userJerseyId: string | null;
  ownerId: string | null;
  clubId: string | null;
  nationalTeamId: string | null;
  seasonLabel: string;
  type: KitType | null;
}): StaffConversationJersey | null {
  if (row.type === null) {
    return null;
  }
  return {
    id: row.userJerseyId,
    ownerId: row.ownerId,
    clubId: row.clubId,
    nationalTeamId: row.nationalTeamId,
    seasonLabel: row.seasonLabel,
    type: row.type,
  };
}

/** Bids of these Conversations, newest first, each with the jersey it was for. */
async function bidsOf(db: Db, conversationIds: string[]) {
  const rows = await db
    .select({
      id: conversationMessage.id,
      senderId: conversationMessage.senderId,
      amountDkk: conversationMessage.bidAmountDkk,
      status: conversationMessage.bidStatus,
      createdAt: conversationMessage.createdAt,
      ...jerseyColumns,
    })
    .from(conversationMessage)
    .innerJoin(season, eq(season.id, conversationMessage.jerseySeasonId))
    .leftJoin(userJersey, eq(userJersey.id, conversationMessage.userJerseyId))
    .where(
      and(
        inArray(conversationMessage.conversationId, conversationIds),
        eq(conversationMessage.kind, "bid"),
      ),
    )
    .orderBy(desc(conversationMessage.createdAt), desc(conversationMessage.id));
  return rows.flatMap((row) => {
    const jersey = jerseyOf(row);
    if (!jersey || row.amountDkk === null || row.status === null) {
      return [];
    }
    const bid: StaffConversationBid = {
      id: row.id,
      senderId: row.senderId,
      amountDkk: row.amountDkk,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      userJersey: jersey,
    };
    return [{ conversationId: row.conversationId, bid }];
  });
}

async function messageCounts(db: Db, conversationIds: string[]): Promise<Map<string, number>> {
  const rows = await db
    .select({ id: conversationMessage.conversationId, total: count() })
    .from(conversationMessage)
    .where(inArray(conversationMessage.conversationId, conversationIds))
    .groupBy(conversationMessage.conversationId);
  return new Map(rows.map((row) => [row.id, row.total]));
}

export async function listConversationsForStaff(
  db: Db,
  query: AdminConversationQuery,
): Promise<{ rows: StaffConversationRow[]; total: number }> {
  const pattern = query.q ? containsPattern(query.q) : null;
  const reported = exists(
    db
      .select({ id: moderationReport.id })
      .from(moderationReport)
      .where(eq(moderationReport.conversationId, conversation.id)),
  );
  const where = and(
    pattern ? or(ilike(lower.handle, pattern), ilike(upper.handle, pattern)) : undefined,
    query.reported === "true" ? reported : query.reported === "false" ? not(reported) : undefined,
  );
  const base = () =>
    db
      .select(head)
      .from(conversation)
      .innerJoin(lower, eq(lower.id, conversation.lowerCollectorId))
      .innerJoin(upper, eq(upper.id, conversation.upperCollectorId))
      .where(where);

  const [counted] = await db
    .select({ total: count() })
    .from(conversation)
    .innerJoin(lower, eq(lower.id, conversation.lowerCollectorId))
    .innerJoin(upper, eq(upper.id, conversation.upperCollectorId))
    .where(where);
  const heads = await base()
    .orderBy(desc(conversation.updatedAt), desc(conversation.id))
    .limit(query.limit)
    .offset(query.offset);
  const ids = heads.map((row) => row.id);
  if (ids.length === 0) {
    return { rows: [], total: counted?.total ?? 0 };
  }

  const [counts, bids, jerseyRows, reportRows] = await Promise.all([
    messageCounts(db, ids),
    bidsOf(db, ids),
    db
      .selectDistinctOn([conversationMessage.conversationId], jerseyColumns)
      .from(conversationMessage)
      .innerJoin(season, eq(season.id, conversationMessage.jerseySeasonId))
      .leftJoin(userJersey, eq(userJersey.id, conversationMessage.userJerseyId))
      .where(
        and(
          inArray(conversationMessage.conversationId, ids),
          isNotNull(conversationMessage.jerseyType),
        ),
      )
      .orderBy(
        conversationMessage.conversationId,
        desc(conversationMessage.createdAt),
        desc(conversationMessage.id),
      ),
    db
      .select({ id: moderationReport.conversationId })
      .from(moderationReport)
      .where(inArray(moderationReport.conversationId, ids)),
  ]);
  const latestBid = new Map<string, StaffConversationBid>();
  for (const { conversationId, bid } of bids) {
    if (!latestBid.has(conversationId)) {
      latestBid.set(conversationId, bid);
    }
  }
  const jerseys = new Map(jerseyRows.map((row) => [row.conversationId, jerseyOf(row)]));
  const reportedIds = new Set(reportRows.map((row) => row.id));

  return {
    total: counted?.total ?? 0,
    rows: heads.map((row) => ({
      id: row.id,
      collectors: collectorsOf(row),
      userJersey: jerseys.get(row.id) ?? null,
      latestBid: latestBid.get(row.id) ?? null,
      messageCount: counts.get(row.id) ?? 0,
      reported: reportedIds.has(row.id),
      lastActivityAt: row.updatedAt.toISOString(),
    })),
  };
}

/** One Conversation for Staff, or null when there is none. */
export async function readConversationForStaff(
  db: Db,
  conversationId: string,
): Promise<StaffConversationDrill | null> {
  const [row] = await db
    .select(head)
    .from(conversation)
    .innerJoin(lower, eq(lower.id, conversation.lowerCollectorId))
    .innerJoin(upper, eq(upper.id, conversation.upperCollectorId))
    .where(eq(conversation.id, conversationId))
    .limit(1);
  if (!row) {
    return null;
  }
  const [counts, bids, reports] = await Promise.all([
    messageCounts(db, [row.id]),
    bidsOf(db, [row.id]),
    db
      .select({
        id: moderationReport.id,
        createdAt: moderationReport.createdAt,
        status: moderationReport.status,
        reporterHandle: reporter.handle,
      })
      .from(moderationReport)
      .leftJoin(reporter, eq(reporter.id, moderationReport.reporterId))
      .where(eq(moderationReport.conversationId, row.id))
      .orderBy(desc(moderationReport.createdAt), desc(moderationReport.id)),
  ]);
  return {
    id: row.id,
    collectors: collectorsOf(row),
    createdAt: row.createdAt.toISOString(),
    lastActivityAt: row.updatedAt.toISOString(),
    messageCount: counts.get(row.id) ?? 0,
    bids: bids.map(({ bid }) => bid),
    reports: reports.map((report) => ({
      id: report.id,
      createdAt: report.createdAt.toISOString(),
      status: report.status,
      reporterHandle: report.reporterHandle,
    })),
  };
}
