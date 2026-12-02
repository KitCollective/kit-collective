import {
  type AdminKitFetchLatest,
  type AdminKitFetchRun,
  adminKitFetchLatestSchema,
  adminKitFetchRunSchema,
} from "@kit/api-contract";
import { type Db, kitFetchRun } from "@kit/db";
import {
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";
import { recordStaffAction } from "../audit/staff-audit.js";
import { DB } from "../db/db.module.js";
import { AdminCatalogService } from "./admin-catalog.service.js";
import {
  FK_LISTING_INGEST,
  type FkListingIngestClient,
  type FkListingIngestRequest,
} from "./fk-listing-ingest.js";

export const KIT_FETCH_HEARTBEAT_MS = Symbol("KIT_FETCH_HEARTBEAT_MS");
export const DEFAULT_KIT_FETCH_HEARTBEAT_MS = 15_000;

const INTERRUPTED = "Fetch kits was interrupted. Try Fetch kits again.";
const FAILED = "Fetch kits failed.";

/** Four missed heartbeats: the process that worked on the run is gone. */
const abandoned = sql<boolean>`(${kitFetchRun.state} = 'running'
  and ${kitFetchRun.heartbeatAt} < now() - interval '60 seconds')`;

type RunRow = typeof kitFetchRun.$inferSelect;

function toRun(row: RunRow): AdminKitFetchRun {
  return adminKitFetchRunSchema.parse({
    id: row.id,
    state: row.state,
    startedAt: row.startedAt.toISOString(),
    ...(row.state === "running" ? {} : { finishedAt: row.finishedAt?.toISOString() }),
    ...(row.state === "succeeded"
      ? { kitsUpserted: row.kitsUpserted, photosWritten: row.photosWritten }
      : {}),
    ...(row.state === "failed" ? { error: row.error } : {}),
  });
}

/** Fetch kits as a run: starting answers at once, and the record holds how it went. */
@Injectable()
export class KitFetchRunService {
  private readonly logger = new Logger(KitFetchRunService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(FK_LISTING_INGEST) private readonly listing: FkListingIngestClient,
    @Inject(KIT_FETCH_HEARTBEAT_MS) private readonly heartbeatMs: number,
    private readonly catalog: AdminCatalogService,
  ) {}

  async start(actorId: string, clubId: string, seasonId: string): Promise<AdminKitFetchRun> {
    const request = await this.catalog.getKitFetchRequest(clubId, seasonId);

    await this.db
      .update(kitFetchRun)
      .set({ state: "failed", error: INTERRUPTED, finishedAt: sql`${kitFetchRun.heartbeatAt}` })
      .where(and(this.ofClubSeason(clubId, seasonId), abandoned));

    // The unique index lets one running row in; of starts at the same time, one inserts.
    const started = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(kitFetchRun)
        .values({ clubId, seasonId })
        .onConflictDoNothing({
          target: [kitFetchRun.clubId, kitFetchRun.seasonId],
          where: sql`state = 'running'`,
        })
        .returning();
      if (row) {
        await recordStaffAction(tx, {
          actorId,
          action: "kit_fetch.started",
          target: { type: "club", id: clubId },
          before: null,
          after: { seasonId, runId: row.id },
        });
      }
      return row;
    });
    // The work starts after the commit: before it, the run is not there for the work to update.
    if (started) {
      void this.work(started.id, request);
      return toRun(started);
    }

    const { run } = await this.latest(clubId, seasonId);
    if (!run) {
      throw new InternalServerErrorException(FAILED);
    }
    return run;
  }

  async latest(clubId: string, seasonId: string): Promise<AdminKitFetchLatest> {
    const [row] = await this.db
      .select({ run: kitFetchRun, abandoned })
      .from(kitFetchRun)
      .where(this.ofClubSeason(clubId, seasonId))
      .orderBy(desc(kitFetchRun.startedAt))
      .limit(1);
    if (!row) {
      return { run: null };
    }
    const run: RunRow = row.abandoned
      ? { ...row.run, state: "failed", error: INTERRUPTED, finishedAt: row.run.heartbeatAt }
      : row.run;
    return adminKitFetchLatestSchema.parse({ run: toRun(run) });
  }

  private ofClubSeason(clubId: string, seasonId: string) {
    return and(eq(kitFetchRun.clubId, clubId), eq(kitFetchRun.seasonId, seasonId));
  }

  private async work(runId: string, request: FkListingIngestRequest): Promise<void> {
    const heartbeat = setInterval(() => {
      this.update(runId, { heartbeatAt: sql`now()` });
    }, this.heartbeatMs);
    heartbeat.unref();
    try {
      const { kitsUpserted, photosWritten } = await this.listing.ingestClubSeason(request);
      await this.update(runId, {
        state: "succeeded",
        kitsUpserted,
        photosWritten,
        finishedAt: sql`now()`,
      });
    } catch (error) {
      if (!(error instanceof HttpException)) {
        this.logger.error(`Run ${runId} failed`, error instanceof Error ? error.stack : undefined);
      }
      await this.update(runId, {
        state: "failed",
        // The client's own exceptions are written for Staff. Anything else may hold internals.
        error: error instanceof HttpException ? error.message : FAILED,
        finishedAt: sql`now()`,
      });
    } finally {
      clearInterval(heartbeat);
    }
  }

  /** Never rejects: a run whose end could not be written loses its heartbeat and ends as failed. */
  private async update(
    runId: string,
    values: Parameters<ReturnType<Db["update"]>["set"]>[0],
  ): Promise<void> {
    try {
      await this.db
        .update(kitFetchRun)
        .set(values)
        .where(and(eq(kitFetchRun.id, runId), eq(kitFetchRun.state, "running")));
    } catch (error) {
      this.logger.error(
        `Run ${runId} was not updated: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
