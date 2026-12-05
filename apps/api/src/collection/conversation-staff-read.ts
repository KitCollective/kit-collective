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
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNotNull,
  not,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { containsPattern } from "../admin/like-pattern.js";

/**
 * What Staff may know about a Conversation without reading it (ADR-0075): who, which UserJersey,
 * the Bids, counts and reports. Only `openConversationForStaff`, behind a report and an audit
 * record, selects `body`.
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

async function messageCounts(
  db: Pick<Db, "select">,
  conversationIds: string[],
): Promise<Map<string, number>> {
  const rows = await db
    .select({ id: conversationMessage.conversationId, total: count() })
    .from(conversationMessage)
    .where(inArray(conversationMessage.conversationId, conversationIds))
    .groupBy(conversationMessage.conversationId);
  return new Map(rows.map((row) => [row.id, row.total]));
}

/** The Conversations a list shows, with how many match in each view and in all (ticket 45). */
export type StaffConversationList = {
  rows: StaffConversationRow[];
  total: number;
  totalAll: number;
  views: { all: number; reported: number; unreported: number };
};

export async function listConversationsForStaff(
  db: Db,
  query: AdminConversationQuery,
): Promise<StaffConversationList> {
  const pattern = query.q ? containsPattern(query.q) : null;
  const reported = exists(
    db
      .select({ id: moderationReport.id })
      .from(moderationReport)
      .where(eq(moderationReport.conversationId, conversation.id)),
  );
  const searched = pattern
    ? or(ilike(lower.handle, pattern), ilike(upper.handle, pattern))
    : undefined;
  const where = and(
    searched,
    query.reported === "true" ? reported : query.reported === "false" ? not(reported) : undefined,
  );
  const messages = sql`(SELECT count(*) FROM conversation_message m
    WHERE m.conversation_id = ${conversation.id})`;
  const order = query.direction === "asc" ? asc : desc;
  const orderBy =
    query.sort === "messages"
      ? [order(messages), order(conversation.id)]
      : query.sort === "activity"
        ? [order(conversation.updatedAt), order(conversation.id)]
        : [desc(conversation.updatedAt), desc(conversation.id)];

  const [[counted], [everything]] = await Promise.all([
    db
      .select({
        all: count(),
        reported: sql<number>`(count(*) FILTER (WHERE ${reported}))::int`,
        unreported: sql<number>`(count(*) FILTER (WHERE NOT ${reported}))::int`,
      })
      .from(conversation)
      .innerJoin(lower, eq(lower.id, conversation.lowerCollectorId))
      .innerJoin(upper, eq(upper.id, conversation.upperCollectorId))
      .where(searched),
    db.select({ total: count() }).from(conversation),
  ]);
  const views = counted ?? { all: 0, reported: 0, unreported: 0 };
  const total =
    query.reported === "true"
      ? views.reported
      : query.reported === "false"
        ? views.unreported
        : views.all;
  const totals = { total, totalAll: everything?.total ?? 0, views };
  const heads = await db
    .select(head)
    .from(conversation)
    .innerJoin(lower, eq(lower.id, conversation.lowerCollectorId))
    .innerJoin(upper, eq(upper.id, conversation.upperCollectorId))
    .where(where)
    .orderBy(...orderBy)
    .limit(query.limit)
    .offset(query.offset);
  const ids = heads.map((row) => row.id);
  if (ids.length === 0) {
    return { rows: [], ...totals };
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
    ...totals,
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

export type StaffConversationMessage = {
  id: string;
  senderId: string;
  kind: "text" | "image" | "bid" | "system";
  text: string | null;
  hasPhoto: boolean;
  bidAmountDkk: number | null;
  bidStatus: "pending" | "accepted" | "declined" | null;
  createdAt: string;
};

export type StaffConversationOpening =
  | { status: "missing" }
  | { status: "unreported" }
  | { status: "open"; reportId: string; messages: StaffConversationMessage[] };

/**
 * Opens a Conversation's messages for Staff, only when a report names it (ADR-0075). `record`
 * runs in the same transaction before any message is read, so a read that cannot be recorded
 * answers nothing.
 */
export async function openConversationForStaff(
  db: Db,
  conversationId: string,
  record: (
    tx: Pick<Db, "insert">,
    facts: { reportId: string; messageCount: number },
  ) => Promise<void>,
): Promise<StaffConversationOpening> {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({ id: conversation.id })
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .limit(1);
    if (!found) {
      return { status: "missing" };
    }
    const [report] = await tx
      .select({ id: moderationReport.id })
      .from(moderationReport)
      .where(eq(moderationReport.conversationId, conversationId))
      .orderBy(desc(moderationReport.createdAt), desc(moderationReport.id))
      .limit(1);
    if (!report) {
      return { status: "unreported" };
    }
    const counts = await messageCounts(tx, [conversationId]);
    await record(tx, { reportId: report.id, messageCount: counts.get(conversationId) ?? 0 });

    const rows = await tx
      .select({
        id: conversationMessage.id,
        senderId: conversationMessage.senderId,
        kind: conversationMessage.kind,
        body: conversationMessage.body,
        imageObjectKey: conversationMessage.imageObjectKey,
        bidAmountDkk: conversationMessage.bidAmountDkk,
        bidStatus: conversationMessage.bidStatus,
        createdAt: conversationMessage.createdAt,
      })
      .from(conversationMessage)
      .where(eq(conversationMessage.conversationId, conversationId))
      .orderBy(conversationMessage.createdAt, conversationMessage.id);
    return {
      status: "open",
      reportId: report.id,
      messages: rows.map((row) => ({
        id: row.id,
        senderId: row.senderId,
        kind: row.kind,
        text: row.body,
        // Only that there is one: the photo's key and bytes stay out of Staff's answer.
        hasPhoto: row.imageObjectKey !== null,
        bidAmountDkk: row.bidAmountDkk,
        bidStatus: row.bidStatus,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  });
}
