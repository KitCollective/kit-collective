import {
  type AdminReportCloseRequest,
  type AdminReportList,
  type AdminReportQuery,
  type AdminReportRow,
  adminReportListSchema,
  adminReportRowSchema,
  type CollectionBlockConversationResponse,
  type CollectionReportConversationResponse,
  collectionBlockConversationResponseSchema,
  collectionReportConversationRequestSchema,
  collectionReportConversationResponseSchema,
  collectionReportPeerRequestSchema,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import { conversation, moderationBlock, moderationReport, user, userJersey } from "@kit/db";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, desc, eq, gte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { recordStaffAction } from "../audit/staff-audit.js";
import { visibleToOthers } from "../collection/visible-to-others.js";
import { DB } from "../db/db.module.js";
import { StaffAlertService } from "../notify/staff-alert.service.js";

const reporterUser = alias(user, "report_reporter");
const reportedUser = alias(user, "report_reported");
const closingUser = alias(user, "report_closed_by");

@Injectable()
export class ModerationService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly staffAlert: StaffAlertService,
  ) {}

  async getBlockedPeerIds(userId: string): Promise<Set<string>> {
    const rows = await this.db
      .select({
        blockerId: moderationBlock.blockerId,
        blockedId: moderationBlock.blockedId,
      })
      .from(moderationBlock)
      .where(or(eq(moderationBlock.blockerId, userId), eq(moderationBlock.blockedId, userId)));

    const blocked = new Set<string>();
    for (const row of rows) {
      if (row.blockerId === userId) {
        blocked.add(row.blockedId);
      } else {
        blocked.add(row.blockerId);
      }
    }
    return blocked;
  }

  async isBlocked(userId: string, peerId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: moderationBlock.id })
      .from(moderationBlock)
      .where(
        or(
          and(eq(moderationBlock.blockerId, userId), eq(moderationBlock.blockedId, peerId)),
          and(eq(moderationBlock.blockerId, peerId), eq(moderationBlock.blockedId, userId)),
        ),
      )
      .limit(1);

    return Boolean(row);
  }

  async blockConversationPeer(
    userId: string,
    conversationId: string,
  ): Promise<CollectionBlockConversationResponse> {
    const peerId = await this.resolveConversationPeerId(userId, conversationId);
    return this.blockPeer(userId, peerId);
  }

  async blockPeer(userId: string, peerId: string): Promise<CollectionBlockConversationResponse> {
    if (peerId === userId) {
      throw new BadRequestException("Cannot block yourself");
    }

    const [existing] = await this.db
      .select({ id: moderationBlock.id })
      .from(moderationBlock)
      .where(and(eq(moderationBlock.blockerId, userId), eq(moderationBlock.blockedId, peerId)))
      .limit(1);

    if (existing) {
      return collectionBlockConversationResponseSchema.parse({ blockId: existing.id });
    }

    const [inserted] = await this.db
      .insert(moderationBlock)
      .values({
        blockerId: userId,
        blockedId: peerId,
      })
      .returning({ id: moderationBlock.id });

    if (!inserted) {
      throw new BadRequestException("Could not create block");
    }

    return collectionBlockConversationResponseSchema.parse({ blockId: inserted.id });
  }

  async reportConversation(
    userId: string,
    conversationId: string,
    rawBody: unknown,
  ): Promise<CollectionReportConversationResponse> {
    const body = parseOr400(collectionReportConversationRequestSchema, rawBody);
    const peerId = await this.resolveConversationPeerId(userId, conversationId);
    return this.fileReport(userId, peerId, body.reason, { conversationId });
  }

  /** A report on a Collector, from their profile, or from one of their jerseys, which it names. */
  async reportPeer(
    userId: string,
    peerId: string,
    rawBody: unknown,
  ): Promise<CollectionReportConversationResponse> {
    const body = parseOr400(collectionReportPeerRequestSchema, rawBody);
    return this.fileReport(userId, peerId, body.reason, { userJerseyId: body.userJerseyId });
  }

  private async fileReport(
    userId: string,
    peerId: string,
    rawReason: string | undefined,
    from: { conversationId?: string; userJerseyId?: string },
  ): Promise<CollectionReportConversationResponse> {
    const reason = rawReason?.trim() || null;

    if (peerId === userId) {
      throw new BadRequestException("Cannot report yourself");
    }

    const [peer] = await this.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, peerId))
      .limit(1);

    if (!peer) {
      throw new NotFoundException("Peer not found");
    }

    // The jersey must be the reported Collector's and one the reporter could see.
    if (from.userJerseyId) {
      const [jersey] = await this.db
        .select({ id: userJersey.id })
        .from(userJersey)
        .where(
          and(
            eq(userJersey.id, from.userJerseyId),
            eq(userJersey.userId, peerId),
            visibleToOthers(),
          ),
        )
        .limit(1);
      if (!jersey) {
        throw new BadRequestException("That jersey is not one of this Collector's to report.");
      }
    }

    const [inserted] = await this.db
      .insert(moderationReport)
      .values({
        reporterId: userId,
        peerId,
        conversationId: from.conversationId ?? null,
        userJerseyId: from.userJerseyId ?? null,
        reason,
      })
      .returning({ id: moderationReport.id, createdAt: moderationReport.createdAt });

    if (!inserted) {
      throw new BadRequestException("Could not create report");
    }

    if (!(await this.reportedJustBefore(userId, peerId, inserted.id, inserted.createdAt))) {
      await this.staffAlert.reportFiled({
        id: inserted.id,
        reason,
        filedAt: inserted.createdAt,
      });
    }

    return collectionReportConversationResponseSchema.parse({ reportId: inserted.id });
  }

  /**
   * Whether the same Collector reported the same Collector in the minute before, so a report sent
   * twice mails Staff once.
   */
  private async reportedJustBefore(
    reporterId: string,
    peerId: string,
    reportId: string,
    filedAt: Date,
  ): Promise<boolean> {
    const [earlier] = await this.db
      .select({ id: moderationReport.id })
      .from(moderationReport)
      .where(
        and(
          eq(moderationReport.reporterId, reporterId),
          eq(moderationReport.peerId, peerId),
          ne(moderationReport.id, reportId),
          gte(moderationReport.createdAt, new Date(filedAt.getTime() - 60_000)),
        ),
      )
      .limit(1);
    return Boolean(earlier);
  }

  /** The Staff queue: reports with one status, newest first. */
  async listReports({ status, limit, offset }: AdminReportQuery): Promise<AdminReportList> {
    const where = eq(moderationReport.status, status);
    const rows = await this.selectReports()
      .where(where)
      .orderBy(desc(moderationReport.createdAt), desc(moderationReport.id))
      .limit(limit)
      .offset(offset);
    const [counted] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(moderationReport)
      .where(where);
    return adminReportListSchema.parse({
      total: counted?.total ?? 0,
      rows: rows.map(toReportRow),
    });
  }

  /**
   * Closes an open report. The update only matches an open row and takes its lock, so of two
   * closes one wins; the record is written in the same transaction.
   */
  async closeReport(
    actorId: string,
    id: string,
    { outcome, note }: AdminReportCloseRequest,
  ): Promise<AdminReportRow> {
    await this.db.transaction(async (tx) => {
      const [closed] = await tx
        .update(moderationReport)
        .set({ status: outcome, closedBy: actorId, closedAt: new Date(), note })
        .where(and(eq(moderationReport.id, id), eq(moderationReport.status, "open")))
        .returning({ id: moderationReport.id });
      if (!closed) {
        const [current] = await tx
          .select({ status: moderationReport.status })
          .from(moderationReport)
          .where(eq(moderationReport.id, id));
        if (!current) {
          throw new NotFoundException("Report not found");
        }
        throw new ConflictException(`This report is already ${current.status}.`);
      }
      await recordStaffAction(tx, {
        actorId,
        action: "report.closed",
        target: { type: "report", id },
        before: { status: "open" },
        after: { status: outcome },
        reason: note,
      });
    });
    return this.getReport(id);
  }

  /** One report, as the queue shows it. */
  async getReport(id: string): Promise<AdminReportRow> {
    const [row] = await this.selectReports().where(eq(moderationReport.id, id));
    if (!row) {
      throw new NotFoundException("Report not found");
    }
    return adminReportRowSchema.parse(toReportRow(row));
  }

  /** The other reports about one Collector, newest first, whatever their status. */
  async listReportsAbout(
    peerId: string,
    exceptId: string,
    { limit, offset }: { limit: number; offset: number },
  ): Promise<AdminReportList> {
    const where = and(eq(moderationReport.peerId, peerId), ne(moderationReport.id, exceptId));
    const rows = await this.selectReports()
      .where(where)
      .orderBy(desc(moderationReport.createdAt), desc(moderationReport.id))
      .limit(limit)
      .offset(offset);
    const [counted] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(moderationReport)
      .where(where);
    return adminReportListSchema.parse({
      total: counted?.total ?? 0,
      rows: rows.map(toReportRow),
    });
  }

  private selectReports() {
    return (
      this.db
        .select({
          report: moderationReport,
          reporterEmail: reporterUser.email,
          reporterHandle: reporterUser.handle,
          reportedEmail: reportedUser.email,
          reportedHandle: reportedUser.handle,
          closedByEmail: closingUser.email,
        })
        .from(moderationReport)
        // Left joins: a report stays when either Collector deleted their account.
        .leftJoin(reporterUser, eq(reporterUser.id, moderationReport.reporterId))
        .leftJoin(reportedUser, eq(reportedUser.id, moderationReport.peerId))
        .leftJoin(closingUser, eq(closingUser.id, moderationReport.closedBy))
        .$dynamic()
    );
  }

  private async resolveConversationPeerId(userId: string, conversationId: string): Promise<string> {
    const [row] = await this.db
      .select({
        lowerCollectorId: conversation.lowerCollectorId,
        upperCollectorId: conversation.upperCollectorId,
      })
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .limit(1);

    if (!row) {
      throw new NotFoundException("Conversation not found");
    }

    if (row.lowerCollectorId !== userId && row.upperCollectorId !== userId) {
      throw new NotFoundException("Conversation not found");
    }

    return row.lowerCollectorId === userId ? row.upperCollectorId : row.lowerCollectorId;
  }
}

type ReportSelection = {
  report: typeof moderationReport.$inferSelect;
  reporterEmail: string | null;
  reporterHandle: string | null;
  reportedEmail: string | null;
  reportedHandle: string | null;
  closedByEmail: string | null;
};

function toReportRow({ report, ...people }: ReportSelection): AdminReportRow {
  return {
    id: report.id,
    createdAt: report.createdAt.toISOString(),
    reporter: { id: report.reporterId, email: people.reporterEmail, handle: people.reporterHandle },
    reported: { id: report.peerId, email: people.reportedEmail, handle: people.reportedHandle },
    reason: report.reason,
    conversationId: report.conversationId,
    // The admin layer names the jersey; the row is null until it does, as for a removed one.
    userJersey: report.userJerseyId ? { id: report.userJerseyId, row: null } : null,
    status: report.status,
    closedBy: report.closedBy ? { id: report.closedBy, email: people.closedByEmail } : null,
    closedAt: report.closedAt?.toISOString() ?? null,
    note: report.note,
  };
}

/** A request body that does not fit the contract is a 400, not a 500. */
function parseOr400<T>(
  schema: { safeParse: (body: unknown) => { success: true; data: T } | { success: false } },
  body: unknown,
): T {
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    throw new BadRequestException("Invalid report");
  }
  return parsed.data;
}
