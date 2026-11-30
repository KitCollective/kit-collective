import { type Db, sortingNotice, visionLog } from "@kit/db";
import { Inject, Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { DB } from "../../db/db.module.js";
import { composeSortingDonePush } from "../kinds/push-sorting-done.js";
import { PushService } from "./push.service.js";

/**
 * How long an open app has to fetch the finished result before it counts as closed. The app polls
 * every two seconds while it is on screen.
 */
const DEFAULT_UNSEEN_DELAY_MS = 10_000;

type FinishedSorting = { jobId: string; userId: string; sessionId: string };

/**
 * "Sorting is done": one push per capture session, only when no app has read the result.
 * The wait is a timer in this process, so a restart inside it drops that one notice.
 */
@Injectable()
export class SortingNoticeService implements OnModuleDestroy {
  private readonly logger = new Logger(SortingNoticeService.name);
  private readonly timers = new Set<NodeJS.Timeout>();

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly pushService: PushService,
  ) {}

  sortingFinished(sorting: FinishedSorting): void {
    const delay = Number(process.env.SORTING_NOTICE_DELAY_MS) || DEFAULT_UNSEEN_DELAY_MS;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      void this.notifyIfUnseen(sorting);
    }, delay);
    this.timers.add(timer);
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

  private async notifyIfUnseen({ jobId, userId, sessionId }: FinishedSorting): Promise<void> {
    try {
      const [job] = await this.db
        .select({ resultReadAt: visionLog.resultReadAt })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .limit(1);
      if (!job || job.resultReadAt) {
        return;
      }
      const tokens = await this.pushService.reachableTokens(userId);
      if (tokens.length === 0) {
        return;
      }
      // The insert is the claim: a second run of the same session finds it taken.
      const claimed = await this.db
        .insert(sortingNotice)
        .values({ userId, sessionId })
        .onConflictDoNothing()
        .returning({ sessionId: sortingNotice.sessionId });
      if (claimed.length === 0) {
        return;
      }
      await this.pushService.deliver(tokens, composeSortingDonePush(sessionId));
    } catch (error) {
      // Error name only: no token reaches the log.
      const name = error instanceof Error ? error.name : "unknown error";
      this.logger.warn(`Sorting notice was not sent (${name}).`);
    }
  }
}
