import { type Db, visionLog } from "@kit/db";
import { Inject, Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { DB } from "../../db/db.module.js";
import type { PushEvent } from "./push-event.js";
import { PushGate } from "./push-gate.service.js";

type StageNotice = Extract<PushEvent, { kind: "sorting-done" | "jerseys-ready" }>;

/**
 * How long an open app has to fetch the finished result before it counts as closed. The app polls
 * every two seconds while it is on screen.
 */
const DEFAULT_UNSEEN_DELAY_MS = 10_000;

type FinishedSorting = { jobId: string; userId: string; sessionId: string };

/** Every stack of a batch-fed grouping job is read; `count` of them are ready jerseys. */
type ReadJerseys = FinishedSorting & { count: number };

/**
 * "Sorting is done" (a grouping sent whole) and "your jerseys are ready" (an upload-first add,
 * once every stack is read): one push per capture session, only when no app has read the result.
 * The wait is a timer in this process, so a restart inside it drops that one notice.
 */
@Injectable()
export class SortingNoticeService implements OnModuleDestroy {
  private readonly logger = new Logger(SortingNoticeService.name);
  private readonly timers = new Set<NodeJS.Timeout>();

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly pushGate: PushGate,
  ) {}

  sortingFinished({ jobId, userId, sessionId }: FinishedSorting): void {
    this.afterUnseenDelay(jobId, { kind: "sorting-done", recipientId: userId, sessionId });
  }

  jerseysRead({ jobId, userId, sessionId, count }: ReadJerseys): void {
    this.afterUnseenDelay(jobId, { kind: "jerseys-ready", recipientId: userId, sessionId, count });
  }

  /** The Collector's app has the finished result, so there is nothing to tell. */
  async resultRead(jobId: string): Promise<void> {
    await this.db
      .update(visionLog)
      .set({ resultReadAt: new Date() })
      .where(eq(visionLog.id, jobId));
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  private afterUnseenDelay(jobId: string, event: StageNotice): void {
    const delay = Number(process.env.SORTING_NOTICE_DELAY_MS) || DEFAULT_UNSEEN_DELAY_MS;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      void this.notifyIfUnseen(jobId, event);
    }, delay);
    this.timers.add(timer);
  }

  private async notifyIfUnseen(jobId: string, event: StageNotice): Promise<void> {
    try {
      const [job] = await this.db
        .select({ resultReadAt: visionLog.resultReadAt })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .limit(1);
      if (!job || job.resultReadAt) {
        return;
      }
      await this.pushGate.send(event);
    } catch (error) {
      const name = error instanceof Error ? error.name : "unknown error";
      this.logger.warn(`Sorting notice was not sent (${name}).`);
    }
  }
}
