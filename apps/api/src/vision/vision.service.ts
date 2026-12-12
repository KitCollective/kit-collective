import { randomUUID } from "node:crypto";
import {
  classifyVisionEval,
  proposeVisionImprove,
  resolveVisionSaveAction,
  type VisionEvalEntityHints,
  type VisionGroupingSuggestions,
  type VisionImproveProposal,
  type VisionJobKind,
  type VisionJobStatus,
  type VisionSuggestions,
  type VisionUserAction,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import {
  catalogLabel,
  playerClubSeason,
  playerNationalTeamSeason,
  season,
  userJerseyPhoto,
  visionImprove,
  visionLog,
} from "@kit/db";
import type { KitType, LabelKind, LabelLocale } from "@kit/domain";
import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { createMemoryObjectStore, type ObjectStoreAdapter } from "../collection/object-store.js";
import { DB } from "../db/db.module.js";
import { SortingNoticeService } from "../notify/push/sorting-notice.service.js";
import { IDENTITY_SUGGEST_PHOTO_CAP } from "./identity-photos-from-suggest.js";
import type {
  VisionAdapter,
  VisionGroupingPhotoInput,
  VisionIdentityPhotoInput,
  VisionInferenceResult,
} from "./vision.adapter.js";
import { VISION_ADAPTER } from "./vision.adapter.js";
import {
  parseClubHintFromVisionRaw,
  parseConfidences,
  parseVisionEvalHints,
  parseZeroKitHits,
  resolveIdentityJob,
  serializeConfidences,
} from "./vision-confidence.js";
import { GroupingPiles, groupingFeedDone, nextGroupingChunk } from "./vision-grouping-chunks.js";
import {
  parseGroupingResult,
  resolveGroupingStatus,
  serializeGroupingResult,
  shouldPreselectGrouping,
} from "./vision-grouping-confidence.js";
import {
  appendPhotoKeys,
  feedOf,
  GROUPING_FEED_MAX_PHOTOS,
  type GroupingFeedState,
  groupingPhotoKey,
  openFeedState,
  parseFeedState,
  parsePhotoKeyList,
  photoIdOfGroupingKey,
  serializeFeedState,
} from "./vision-grouping-feed.js";
import { groupingThumbFromUpload } from "./vision-grouping-thumb.js";
import {
  failVisionJob,
  systemClock,
  type VisionClock,
  type VisionFailureCode,
} from "./vision-job-queue.js";
import { VisionTransientError } from "./vision-read-retry.js";
import { stackIdOf, stacksToRead } from "./vision-stack-reads.js";

/** Where the photos of a queued Vision job are kept until it has run (R2). */
export const VISION_PHOTO_STORE = Symbol("VISION_PHOTO_STORE");

/** The clock the queue reads; tests move it instead of waiting. */
export const VISION_CLOCK = Symbol("VISION_CLOCK");

/** Why an append or finish was refused; the controller turns it into an HTTP answer. */
export class GroupingFeedRefusal extends Error {
  constructor(readonly reason: "not-found" | "closed" | "too-many") {
    super(`Grouping job ${reason}`);
    this.name = "GroupingFeedRefusal";
  }
}

export type PersistVisionLabelSelected = {
  clubId?: string;
  nationalTeamId?: string;
  seasonId: string;
  type: KitType;
  catalogKitId?: string | null;
  playerId?: string;
  patchId?: string;
};

/** A photo of a queued job: where it is kept in the photo store, never its bytes. */
export type QueuedVisionPhoto = { key: string; role?: string; photoId?: string };

/** What a queued job runs from, kept on its `vision_log` row: keys and ids, never photo bytes. */
export type VisionJobPayload = {
  jobId: string;
  userId: string;
  kind: VisionJobKind;
  draftId?: string;
  sessionId?: string;
  identityPhotos?: QueuedVisionPhoto[];
  groupingPhotoKeys?: string[];
  groupingPriorGroups?: Array<{ photoIds: string[] }>;
  /** A grouping job fed in batches: sort what has arrived, photos come from the photo store. */
  groupingFeed?: true;
  /** An identity read of one stack of a batch-fed grouping job; photos from the photo store. */
  stackRead?: { groupingJobId: string; photoKeys: string[] };
};

/** A job as an endpoint hands it over, with the photos it was sent. */
export type VisionJobRequest = Omit<VisionJobPayload, "identityPhotos" | "groupingPhotoKeys"> & {
  identityPhotos?: VisionIdentityPhotoInput[];
  groupingPhotos?: VisionGroupingPhotoInput[];
};

const IDENTITY_PHOTO_PREFIX = "vision-identity";

@Injectable()
export class VisionService {
  private readonly logger = new Logger(VisionService.name);
  /** One feed step per job at a time in this process; the queue's claim guards across processes. */
  private readonly feedSteps = new Map<string, Promise<void>>();
  private readonly photoStore: ObjectStoreAdapter;
  private readonly clock: VisionClock;
  /** Told when this service queued a job itself (a stack read), so a worker can wake. */
  private onQueued: (payload: VisionJobPayload) => void = () => undefined;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(VISION_ADAPTER) private readonly adapter: VisionAdapter,
    private readonly sortingNotice: SortingNoticeService,
    @Optional() @Inject(VISION_PHOTO_STORE) photoStore?: ObjectStoreAdapter,
    @Optional() @Inject(VISION_CLOCK) clock?: VisionClock,
  ) {
    this.photoStore = photoStore ?? createMemoryObjectStore();
    this.clock = clock ?? systemClock;
  }

  /**
   * Keeps a job's photos in the photo store and returns what the queue keeps: their keys. Photo
   * bytes never go on a queue row.
   */
  async storePhotos(request: VisionJobRequest): Promise<VisionJobPayload> {
    const { identityPhotos, groupingPhotos, ...payload } = request;
    const stored: VisionJobPayload = { ...payload };
    if (identityPhotos) {
      stored.identityPhotos = await Promise.all(
        identityPhotos.map(async (photo, index) => {
          const key = `${IDENTITY_PHOTO_PREFIX}/${request.jobId}/${index}.jpg`;
          await this.photoStore.putObject(key, photo.bytes);
          return {
            key,
            ...(photo.role ? { role: photo.role } : {}),
            ...(photo.photoId ? { photoId: photo.photoId } : {}),
          };
        }),
      );
    }
    if (groupingPhotos) {
      stored.groupingPhotoKeys = await Promise.all(
        groupingPhotos.map(async (photo) => {
          const key = groupingPhotoKey(request.jobId, photo.photoId);
          await this.photoStore.putObject(key, photo.bytes);
          return key;
        }),
      );
    }
    return stored;
  }

  /** Photos a job no longer needs once it has ended. A grouping fed in batches drops its own. */
  private async dropPhotos(payload: VisionJobPayload): Promise<void> {
    const keys = [
      ...(payload.identityPhotos ?? []).map((photo) => photo.key),
      ...(payload.groupingPhotoKeys ?? []),
    ];
    for (const key of keys) {
      await this.photoStore.deleteObject(key).catch(() => undefined);
    }
  }

  /**
   * Ends a queued job `failed` with a code, after its last try or when it went stale, and does
   * what its ending would have done: its photos go, and its grouping hears that a read ended.
   */
  async failJob(payload: VisionJobPayload, code: VisionFailureCode): Promise<void> {
    if (await failVisionJob(this.db, payload.jobId, code)) {
      this.logger.warn(`Vision job ${payload.jobId} failed: ${code}`);
    }
    await this.afterFailure(payload);
  }

  /** What follows a job that ended failed outside its own run (the last try, the sweeper). */
  async afterFailure(payload: VisionJobPayload): Promise<void> {
    await this.dropPhotos(payload);
    const groupingJobId =
      payload.stackRead?.groupingJobId ?? (payload.groupingFeed && payload.jobId);
    if (groupingJobId) {
      await this.settleStackReads(groupingJobId, payload.userId).catch(() => {
        // Fail open: the next read that ends settles the job.
      });
    }
  }

  async createJob(
    userId: string,
    options: {
      kind?: VisionJobKind;
      draftId?: string;
      sessionId?: string;
    } = {},
  ): Promise<string> {
    const [row] = await this.db
      .insert(visionLog)
      .values({
        userId,
        draftId: options.draftId ?? null,
        kind: options.kind ?? "identity",
        status: "pending",
      })
      .returning({ id: visionLog.id });

    if (!row) {
      throw new Error("Could not create vision job");
    }

    return row.id;
  }

  /** Who hears that this service queued a job itself: the worker, or a test. */
  useQueue(onQueued: (payload: VisionJobPayload) => void): void {
    this.onQueued = onQueued;
  }

  /**
   * Runs one try of a job. A failure that may pass throws `VisionTransientError` and leaves the
   * row `pending` for the queue to try again; any other failure ends the job `failed`.
   */
  async processJob(payload: VisionJobPayload): Promise<void> {
    if (payload.kind === "grouping" && payload.groupingFeed) {
      await this.stepGroupingFeed(payload.jobId, payload.userId);
      return;
    }
    if (payload.kind === "grouping") {
      await this.processGroupingJob(payload);
      return;
    }

    if (payload.stackRead && !(await this.isPending(payload.jobId))) {
      // The queue ran this read again: its answer stands, and its photos may be gone.
      return;
    }

    let result: VisionInferenceResult | null = null;
    let status: VisionJobStatus = "noop";
    let lastError: VisionFailureCode | null = null;

    try {
      const photos = await this.loadStackPhotos(
        payload.stackRead?.photoKeys.map((key) => ({ key })) ?? payload.identityPhotos ?? [],
      );
      if (photos.length === 0) {
        throw new Error("Identity vision job missing photo bytes");
      }
      result = await this.adapter.infer(photos, { userId: payload.userId });
      const resolved = resolveIdentityJob(result);
      status = resolved.status;
      result = resolved.storedResult;
    } catch (error) {
      if (error instanceof VisionTransientError) {
        this.logger.warn(`Vision read ${payload.jobId} failed for now: ${error.message}`);
        throw error;
      }
      status = "failed";
      lastError = "error";
    }

    try {
      await this.db
        .update(visionLog)
        .set({
          status,
          lastError,
          suggestedClubId: result?.clubId ?? null,
          suggestedNationalTeamId: result?.nationalTeamId ?? null,
          suggestedSeasonId: result?.seasonId ?? null,
          suggestedCatalogKitId: result?.catalogKitId ?? null,
          suggestedType: result?.type ?? null,
          suggestedPlayerId: result?.playerId ?? null,
          suggestedPatchId: result?.patchId ?? null,
          visionRaw: result?.visionRaw ?? null,
          confidences: result?.confidences ? serializeConfidences(result.confidences) : null,
          latencyMs: result?.latencyMs ?? null,
          model: result?.model ?? null,
          updatedAt: new Date(),
        })
        .where(
          payload.stackRead
            ? and(eq(visionLog.id, payload.jobId), eq(visionLog.status, "pending"))
            : eq(visionLog.id, payload.jobId),
        );
    } catch {
      // Fail open — a late or orphaned worker must not reject the Save path.
    }
    if (payload.stackRead) {
      await this.settleStackReads(payload.stackRead.groupingJobId, payload.userId).catch(() => {
        // Fail open: the next read that ends settles the job.
      });
    }
    await this.dropPhotos(payload);
  }

  private async processGroupingJob(payload: VisionJobPayload): Promise<void> {
    let status: VisionJobStatus = "noop";
    let lastError: VisionFailureCode | null = null;
    let grouping: VisionGroupingSuggestions | null = null;

    try {
      const photos = await this.loadPhotos(payload.groupingPhotoKeys ?? []);
      if (!this.adapter.inferGrouping || photos.length < 2) {
        status = "noop";
      } else {
        const result = await this.adapter.inferGrouping(
          photos,
          {
            priorGroups: payload.groupingPriorGroups,
            onPiles: (groups) => this.savePilesSoFar(payload.jobId, groups),
          },
          { userId: payload.userId },
        );
        const resolved = resolveGroupingStatus(result);
        status = resolved.status;
        if (resolved.result) {
          grouping = {
            groups: resolved.result.groups.map((group) => ({
              photoIds: group.photoIds,
              confidence: group.confidence,
            })),
          };
        }
      }
    } catch (error) {
      if (error instanceof VisionTransientError) {
        this.logger.warn(`Vision grouping ${payload.jobId} failed for now: ${error.message}`);
        throw error;
      }
      status = "failed";
      lastError = "error";
    }

    try {
      await this.db
        .update(visionLog)
        .set({
          status,
          lastError,
          groupingResult: grouping ? serializeGroupingResult(grouping) : null,
          confidences: grouping
            ? serializeConfidences({
                overall: Math.max(...grouping.groups.map((group) => group.confidence ?? 0)),
              })
            : null,
          updatedAt: new Date(),
        })
        .where(eq(visionLog.id, payload.jobId));
      if (status === "ready" && payload.sessionId) {
        this.sortingNotice.sortingFinished({
          jobId: payload.jobId,
          userId: payload.userId,
          sessionId: payload.sessionId,
        });
      }
    } catch {
      // Fail open — grouping must not block Save.
    }
    await this.dropPhotos(payload);
  }

  /**
   * The piles a large grouping has found so far, kept on the job while it is still pending, so
   * the app can start on them before the last call answers. The final write replaces them.
   */
  private async savePilesSoFar(
    jobId: string,
    groups: Array<{ photoIds: string[]; confidence: number }>,
  ): Promise<void> {
    try {
      await this.db
        .update(visionLog)
        .set({ groupingResult: serializeGroupingResult({ groups }), updatedAt: new Date() })
        .where(and(eq(visionLog.id, jobId), eq(visionLog.status, "pending")));
    } catch {
      // Fail open: the piles still arrive with the finished job.
    }
  }

  /** Opens a grouping job that receives its photos in batches. */
  async openGroupingFeed(
    userId: string,
    input: { sessionId?: string; priorGroups?: Array<{ photoIds: string[] }> },
  ): Promise<string> {
    const [row] = await this.db
      .insert(visionLog)
      .values({
        userId,
        kind: "grouping",
        status: "pending",
        photoKeys: JSON.stringify([]),
        groupingResult: serializeFeedState(openFeedState(input)),
      })
      .returning({ id: visionLog.id });
    if (!row) {
      throw new Error("Could not create vision job");
    }
    return row.id;
  }

  /**
   * Keeps one batch of photos in the photo store and on the job, in upload order. A photo sent
   * again keeps its place. Returns how many photos the job has. The caller enqueues a step.
   */
  async appendGroupingPhotos(
    userId: string,
    jobId: string,
    photos: Array<{ photoId: string; bytes: Uint8Array }>,
  ): Promise<number> {
    const before = await this.openFeedRow(userId, jobId);
    const keys = photos.map((photo) => groupingPhotoKey(jobId, photo.photoId));
    if (appendPhotoKeys(before.keys, keys).length > GROUPING_FEED_MAX_PHOTOS) {
      throw new GroupingFeedRefusal("too-many");
    }
    await Promise.all(
      photos.map((photo, index) => this.photoStore.putObject(keys[index] ?? "", photo.bytes)),
    );
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ photoKeys: visionLog.photoKeys, groupingResult: visionLog.groupingResult })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .for("update");
      const state = parseFeedState(row?.groupingResult);
      if (!row || !state || state.feed.finished) {
        throw new GroupingFeedRefusal("closed");
      }
      const next = appendPhotoKeys(parsePhotoKeyList(row.photoKeys), keys);
      await tx
        .update(visionLog)
        .set({ photoKeys: JSON.stringify(next), updatedAt: new Date() })
        .where(eq(visionLog.id, jobId));
      return next.length;
    });
  }

  /** No more photos come: the rest is sorted as the last call. The caller enqueues a step. */
  async finishGroupingFeed(userId: string, jobId: string): Promise<void> {
    await this.openFeedRow(userId, jobId, { allowFinished: true });
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ groupingResult: visionLog.groupingResult })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .for("update");
      const state = parseFeedState(row?.groupingResult);
      if (!state || state.feed.finished) {
        return;
      }
      state.feed.finished = true;
      await tx
        .update(visionLog)
        .set({ groupingResult: serializeFeedState(state), updatedAt: new Date() })
        .where(eq(visionLog.id, jobId));
    });
  }

  private async openFeedRow(
    userId: string,
    jobId: string,
    { allowFinished = false }: { allowFinished?: boolean } = {},
  ): Promise<{ keys: string[] }> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jobId)) {
      throw new GroupingFeedRefusal("not-found");
    }
    const [row] = await this.db
      .select({
        userId: visionLog.userId,
        kind: visionLog.kind,
        status: visionLog.status,
        photoKeys: visionLog.photoKeys,
        groupingResult: visionLog.groupingResult,
      })
      .from(visionLog)
      .where(eq(visionLog.id, jobId))
      .limit(1);
    const state = parseFeedState(row?.groupingResult);
    if (!row || row.userId !== userId || row.kind !== "grouping" || !state) {
      throw new GroupingFeedRefusal("not-found");
    }
    if (row.status !== "pending" || (state.feed.finished && !allowFinished)) {
      throw new GroupingFeedRefusal("closed");
    }
    return { keys: parsePhotoKeyList(row.photoKeys) };
  }

  /**
   * Sorts what has arrived on a batch-fed job: a call for every full chunk waiting, the rest once
   * the job is finished, then marks it ready. Steps of one job run one after another. A step
   * that fails rejects, so the queue tries it again or ends the job `failed`.
   */
  stepGroupingFeed(jobId: string, userId: string): Promise<void> {
    const previous = this.feedSteps.get(jobId) ?? Promise.resolve();
    const step = previous
      .catch(() => undefined)
      .then(() => this.runGroupingFeed(jobId, userId))
      .finally(() => {
        if (this.feedSteps.get(jobId) === step) {
          this.feedSteps.delete(jobId);
        }
      });
    this.feedSteps.set(jobId, step);
    return step;
  }

  private async runGroupingFeed(jobId: string, userId: string): Promise<void> {
    for (;;) {
      const [row] = await this.db
        .select({
          status: visionLog.status,
          photoKeys: visionLog.photoKeys,
          groupingResult: visionLog.groupingResult,
        })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .limit(1);
      const state = parseFeedState(row?.groupingResult);
      if (!row || !state || row.status !== "pending") {
        return;
      }
      const keys = parsePhotoKeyList(row.photoKeys);
      const feed = feedOf(state, keys.length);
      if (groupingFeedDone(feed)) {
        await this.closeGroupingFeed(jobId, userId, state, keys);
        return;
      }
      const chunk = nextGroupingChunk(feed);
      if (!chunk) {
        return;
      }
      const piles = GroupingPiles.resume(state.feed.priorGroups, state.groups);
      const fresh = await this.loadGroupingPhotos(keys.slice(chunk.start, chunk.end));
      const tailIds = piles.tailAfter(
        photoIdOfGroupingKey(keys[chunk.start - 1] ?? "") ?? undefined,
      );
      const tail = await this.loadGroupingPhotos(tailIds.map((id) => groupingPhotoKey(jobId, id)));
      const answered =
        fresh.length > 0 &&
        (await piles.runCall(fresh, tail, async (shown, carried) => {
          if (!this.adapter.inferGrouping) {
            return null;
          }
          const result = await this.adapter.inferGrouping(
            shown,
            { priorGroups: carried, chunkSize: shown.length },
            { userId },
          );
          return result?.groups ?? null;
        }));
      const moved = await this.saveGroupingStep(jobId, chunk.start, (latest) => ({
        groups: piles.grown(),
        feed: {
          ...latest.feed,
          consumed: chunk.end,
          calls: latest.feed.calls + 1,
          answered: latest.feed.answered + (answered ? 1 : 0),
        },
      }));
      // Counts only: never photo bytes or ids.
      this.logger.log(
        `Vision grouping job step: photos ${chunk.start + 1}-${chunk.end} of ${keys.length}${
          feed.finished ? "" : "+"
        }, ${answered ? "answered" : "no groups"}${moved ? "" : ", lost a race and was dropped"}`,
      );
      if (moved) {
        await this.startStackReads(jobId, userId);
      }
    }
  }

  /** Writes a step's piles unless another step has moved the job on; keeps a later finish. */
  private async saveGroupingStep(
    jobId: string,
    consumedBefore: number,
    next: (latest: GroupingFeedState) => GroupingFeedState,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ status: visionLog.status, groupingResult: visionLog.groupingResult })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .for("update");
      const latest = parseFeedState(row?.groupingResult);
      if (!row || !latest || row.status !== "pending" || latest.feed.consumed !== consumedBefore) {
        return false;
      }
      await tx
        .update(visionLog)
        .set({ groupingResult: serializeFeedState(next(latest)), updatedAt: new Date() })
        .where(eq(visionLog.id, jobId));
      return true;
    });
  }

  private async closeGroupingFeed(
    jobId: string,
    userId: string,
    state: GroupingFeedState,
    keys: string[],
  ): Promise<void> {
    const groups = state.groups;
    const status: VisionJobStatus = groups.length > 0 ? "ready" : "noop";
    const [closed] = await this.db
      .update(visionLog)
      .set({
        status,
        confidences:
          groups.length > 0
            ? serializeConfidences({
                overall: Math.max(...groups.map((group) => group.confidence)),
              })
            : null,
        updatedAt: new Date(),
      })
      .where(and(eq(visionLog.id, jobId), eq(visionLog.status, "pending")))
      .returning({ id: visionLog.id });
    if (!closed) {
      return;
    }
    this.logger.log(
      `Vision grouping job closed: ${keys.length} photos, ${groups.length} piles, ${state.feed.answered}/${state.feed.calls} calls answered`,
    );
    // The last stacks are read now; the Collector hears once every stack is read.
    await this.startStackReads(jobId, userId);
    await this.settleStackReads(jobId, userId);
  }

  /**
   * Starts the identity read of every stack no later call can change, once each: an identity
   * job per stack, read from the uploaded photos while the rest are still being grouped.
   */
  private async startStackReads(jobId: string, userId: string): Promise<void> {
    const started = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ photoKeys: visionLog.photoKeys, groupingResult: visionLog.groupingResult })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .for("update");
      const state = parseFeedState(row?.groupingResult);
      if (!row || !state || state.feed.readsSettled) {
        return [];
      }
      const stacks = stacksToRead(state, parsePhotoKeyList(row.photoKeys));
      if (stacks.length === 0) {
        return [];
      }
      // Each read is queued in the same transaction that records it: none is ever lost.
      const queuedAt = this.clock.now();
      const begun = stacks.map((stack) => ({
        stackId: stackIdOf(stack) ?? "",
        payload: {
          jobId: randomUUID(),
          userId,
          kind: "identity",
          stackRead: {
            groupingJobId: jobId,
            photoKeys: stack.photoIds
              .slice(0, IDENTITY_SUGGEST_PHOTO_CAP)
              .map((photoId) => groupingPhotoKey(jobId, photoId)),
          },
        } satisfies VisionJobPayload,
      }));
      await tx.insert(visionLog).values(
        begun.map(({ payload }) => ({
          id: payload.jobId,
          userId,
          kind: payload.kind,
          status: "pending" as const,
          payload,
          nextRunAt: queuedAt,
        })),
      );
      state.feed.reads.push(
        ...begun.map(({ stackId, payload }) => ({ stackId, jobId: payload.jobId })),
      );
      await tx
        .update(visionLog)
        .set({ groupingResult: serializeFeedState(state), updatedAt: new Date() })
        .where(eq(visionLog.id, jobId));
      return begun;
    });
    for (const read of started) {
      this.onQueued(read.payload);
    }
    if (started.length > 0) {
      this.logger.log(`Vision grouping job: ${started.length} stack read(s) started`);
    }
  }

  /**
   * Once the job is grouped and every stack is read (or failed): the photos go, and the
   * Collector is told once how many jerseys are ready. Nothing on a later call.
   */
  private async settleStackReads(jobId: string, userId: string): Promise<void> {
    const settled = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          status: visionLog.status,
          photoKeys: visionLog.photoKeys,
          groupingResult: visionLog.groupingResult,
        })
        .from(visionLog)
        .where(eq(visionLog.id, jobId))
        .for("update");
      const state = parseFeedState(row?.groupingResult);
      if (!row || !state || row.status === "pending" || state.feed.readsSettled) {
        return null;
      }
      const readIds = state.feed.reads.map((read) => read.jobId);
      const reads =
        readIds.length > 0
          ? await tx
              .select({ status: visionLog.status })
              .from(visionLog)
              .where(inArray(visionLog.id, readIds))
          : [];
      if (reads.some((read) => read.status === "pending")) {
        return null;
      }
      state.feed.readsSettled = true;
      await tx
        .update(visionLog)
        .set({ photoKeys: null, groupingResult: serializeFeedState(state), updatedAt: new Date() })
        .where(eq(visionLog.id, jobId));
      return {
        keys: parsePhotoKeyList(row.photoKeys),
        stacks: reads.length,
        ready: reads.filter((read) => read.status === "ready").length,
        sessionId: state.feed.sessionId,
      };
    });
    if (!settled) {
      return;
    }
    this.logger.log(`Vision grouping job read: ${settled.ready} of ${settled.stacks} stacks ready`);
    if (settled.sessionId && settled.ready > 0) {
      this.sortingNotice.jerseysRead({
        jobId,
        userId,
        sessionId: settled.sessionId,
        count: settled.ready,
      });
    }
    // The photos were only kept for grouping and reading.
    for (const key of settled.keys) {
      await this.photoStore.deleteObject(key).catch(() => undefined);
    }
  }

  private async isPending(jobId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ status: visionLog.status })
      .from(visionLog)
      .where(eq(visionLog.id, jobId))
      .limit(1);
    return row?.status === "pending";
  }

  /** The photos of one read at the size they were uploaded; a photo that is gone is left out. */
  private async loadStackPhotos(photos: QueuedVisionPhoto[]): Promise<VisionIdentityPhotoInput[]> {
    const loaded = await Promise.all(
      photos.map(async ({ key, ...photo }) => {
        const bytes = await this.photoStore.getObject(key);
        return bytes ? [{ ...photo, bytes }] : [];
      }),
    );
    return loaded.flat();
  }

  /** The photos of an inline grouping as they were sent; a photo that is gone is left out. */
  private async loadPhotos(keys: string[]): Promise<VisionGroupingPhotoInput[]> {
    const loaded = await Promise.all(
      keys.map(async (key) => {
        const photoId = photoIdOfGroupingKey(key);
        const bytes = photoId ? await this.photoStore.getObject(key) : null;
        return photoId && bytes ? [{ photoId, bytes }] : [];
      }),
    );
    return loaded.flat();
  }

  /** A grouping's stacks with the state of their reads, for a job fed in batches. */
  private async withStackReads(
    grouping: VisionGroupingSuggestions,
    state: GroupingFeedState | null,
  ): Promise<VisionGroupingSuggestions> {
    const reads = state?.feed.reads ?? [];
    if (reads.length === 0) {
      return grouping;
    }
    const rows = await this.db
      .select({ id: visionLog.id, status: visionLog.status })
      .from(visionLog)
      .where(
        inArray(
          visionLog.id,
          reads.map((read) => read.jobId),
        ),
      );
    const statusOf = new Map(rows.map((row) => [row.id, row.status]));
    const readOf = new Map(reads.map((read) => [read.stackId, read.jobId]));
    return {
      groups: grouping.groups.map((group) => {
        const jobId = readOf.get(stackIdOf(group) ?? "");
        const status = jobId ? statusOf.get(jobId) : undefined;
        return jobId && status ? { ...group, read: { jobId, status } } : group;
      }),
    };
  }

  /** The photos behind `keys` made small for grouping; a photo that is gone is left out. */
  private async loadGroupingPhotos(
    keys: string[],
  ): Promise<Array<{ photoId: string; bytes: Uint8Array }>> {
    const loaded = await Promise.all(
      keys.map(async (key) => {
        const photoId = photoIdOfGroupingKey(key);
        const bytes = photoId ? await this.photoStore.getObject(key) : null;
        return photoId && bytes ? [{ photoId, bytes: await groupingThumbFromUpload(bytes) }] : [];
      }),
    );
    return loaded.flat();
  }

  async findActiveJobForDraft(userId: string, draftId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ id: visionLog.id })
      .from(visionLog)
      .where(
        and(
          eq(visionLog.userId, userId),
          eq(visionLog.draftId, draftId),
          inArray(visionLog.status, ["pending", "ready"]),
        ),
      )
      .orderBy(desc(visionLog.createdAt))
      .limit(1);

    return row?.id ?? null;
  }

  async getJob(
    userId: string,
    jobId: string,
    locale: LabelLocale = "da",
  ): Promise<{
    jobId: string;
    status: VisionJobStatus;
    kind?: VisionJobKind;
    preselect?: boolean;
    fieldPreselect?: {
      club?: boolean;
      nationalTeam?: boolean;
      season?: boolean;
      type?: boolean;
      player?: boolean;
      badge?: boolean;
    };
    catalogMiss?: boolean;
    catalogLikely?: boolean;
    clubHint?: string;
    nationalTeamHint?: string;
    suggestions?: VisionSuggestions;
    grouping?: VisionGroupingSuggestions;
  } | null> {
    const [row] = await this.db
      .select({
        id: visionLog.id,
        userId: visionLog.userId,
        kind: visionLog.kind,
        status: visionLog.status,
        suggestedClubId: visionLog.suggestedClubId,
        suggestedNationalTeamId: visionLog.suggestedNationalTeamId,
        suggestedSeasonId: visionLog.suggestedSeasonId,
        suggestedCatalogKitId: visionLog.suggestedCatalogKitId,
        suggestedType: visionLog.suggestedType,
        suggestedPlayerId: visionLog.suggestedPlayerId,
        suggestedPatchId: visionLog.suggestedPatchId,
        confidences: visionLog.confidences,
        groupingResult: visionLog.groupingResult,
        visionRaw: visionLog.visionRaw,
      })
      .from(visionLog)
      .where(eq(visionLog.id, jobId))
      .limit(1);

    if (!row || row.userId !== userId) {
      return null;
    }

    if (row.status !== "ready") {
      // A large grouping shows the piles found so far while it runs. Older apps wait for
      // `ready` and never read `grouping` on a pending job.
      const piles =
        row.kind === "grouping" && row.status === "pending"
          ? parseGroupingResult(row.groupingResult)
          : null;
      const sofar = piles
        ? await this.withStackReads(piles, parseFeedState(row.groupingResult))
        : null;
      return {
        jobId: row.id,
        status: row.status,
        kind: row.kind,
        ...(sofar ? { grouping: sofar } : {}),
      };
    }

    if (row.kind === "grouping") {
      const piles = parseGroupingResult(row.groupingResult);
      if (!piles) {
        return {
          jobId: row.id,
          status: row.status,
          kind: row.kind,
        };
      }

      const feed = parseFeedState(row.groupingResult);
      const grouping = await this.withStackReads(piles, feed);
      // The app has the piles now, so it is not told about them again. A job fed in batches
      // counts as seen only once the app has every stack read.
      if (!feed || feed.feed.readsSettled) {
        await this.sortingNotice.resultRead(row.id);
      }

      const confidences = parseConfidences(row.confidences);
      const overall = confidences?.overall ?? 0;
      return {
        jobId: row.id,
        status: row.status,
        kind: row.kind,
        preselect: shouldPreselectGrouping(overall),
        grouping,
      };
    }

    const confidences = parseConfidences(row.confidences);
    const clubHint = parseClubHintFromVisionRaw(row.visionRaw);
    const resolved = resolveIdentityJob({
      clubId: row.suggestedClubId ?? undefined,
      nationalTeamId: row.suggestedNationalTeamId ?? undefined,
      seasonId: row.suggestedSeasonId ?? undefined,
      catalogKitId: row.suggestedCatalogKitId ?? undefined,
      type: row.suggestedType ?? undefined,
      playerId: row.suggestedPlayerId ?? undefined,
      patchId: row.suggestedPatchId ?? undefined,
      clubHint,
      confidences: confidences ?? undefined,
      visionRaw: row.visionRaw ?? undefined,
    });

    const clubLabel = row.suggestedClubId
      ? await this.resolveEntityLabel("club", row.suggestedClubId, locale)
      : undefined;
    const nationalTeamLabel = row.suggestedNationalTeamId
      ? await this.resolveEntityLabel("national_team", row.suggestedNationalTeamId, locale)
      : undefined;
    const seasonLabel = row.suggestedSeasonId
      ? await this.resolveSeasonLabel(row.suggestedSeasonId)
      : undefined;
    const playerLabel = row.suggestedPlayerId
      ? await this.resolveEntityLabel("player", row.suggestedPlayerId, locale)
      : undefined;
    const patchLabel = row.suggestedPatchId
      ? await this.resolveEntityLabel("patch", row.suggestedPatchId, locale)
      : undefined;

    const suggestions: VisionSuggestions = {
      ...resolved.suggestions,
      clubLabel: clubLabel ?? undefined,
      nationalTeamLabel: nationalTeamLabel ?? undefined,
      seasonLabel: seasonLabel ?? undefined,
      playerLabel: playerLabel ?? undefined,
      patchLabel: patchLabel ?? undefined,
    };

    if (suggestions.playerId && !suggestions.playerNumber && row.suggestedSeasonId) {
      if (row.suggestedClubId) {
        const [squadRow] = await this.db
          .select({ squadNumber: playerClubSeason.squadNumber })
          .from(playerClubSeason)
          .where(
            and(
              eq(playerClubSeason.playerId, suggestions.playerId),
              eq(playerClubSeason.clubId, row.suggestedClubId),
              eq(playerClubSeason.seasonId, row.suggestedSeasonId),
            ),
          )
          .limit(1);
        if (squadRow?.squadNumber != null) {
          suggestions.playerNumber = String(squadRow.squadNumber);
        }
      } else if (row.suggestedNationalTeamId) {
        const [squadRow] = await this.db
          .select({ squadNumber: playerNationalTeamSeason.squadNumber })
          .from(playerNationalTeamSeason)
          .where(
            and(
              eq(playerNationalTeamSeason.playerId, suggestions.playerId),
              eq(playerNationalTeamSeason.nationalTeamId, row.suggestedNationalTeamId),
              eq(playerNationalTeamSeason.seasonId, row.suggestedSeasonId),
            ),
          )
          .limit(1);
        if (squadRow?.squadNumber != null) {
          suggestions.playerNumber = String(squadRow.squadNumber);
        }
      }
    }

    const hasSuggestions = Boolean(
      suggestions.clubId ||
        suggestions.nationalTeamId ||
        suggestions.seasonId ||
        suggestions.type ||
        suggestions.catalogKitId ||
        suggestions.playerId ||
        suggestions.patchId ||
        suggestions.clubLabel ||
        suggestions.nationalTeamLabel ||
        suggestions.seasonLabel ||
        suggestions.playerLabel ||
        suggestions.patchLabel,
    );

    return {
      jobId: row.id,
      status: row.status,
      kind: row.kind,
      preselect: resolved.preselect,
      fieldPreselect: resolved.fieldPreselect,
      catalogMiss: resolved.catalogMiss || undefined,
      catalogLikely: resolved.catalogLikely,
      clubHint: resolved.clubHint,
      nationalTeamHint: resolved.nationalTeamHint,
      suggestions: hasSuggestions ? suggestions : undefined,
    };
  }

  private async resolveEntityLabel(
    entityType: "club" | "national_team" | "player" | "patch",
    entityId: string,
    locale: LabelLocale,
  ): Promise<string | null> {
    const rows = await this.db
      .select({ label: catalogLabel.text, locale: catalogLabel.locale, kind: catalogLabel.kind })
      .from(catalogLabel)
      .where(and(eq(catalogLabel.entityType, entityType), eq(catalogLabel.entityId, entityId)));

    const entityLabels = rows.filter((row) => row.label);
    return (
      entityLabels.find((row) => row.locale === locale && row.kind === "label")?.label ??
      entityLabels.find((row) => row.locale === "mul" && row.kind === "label")?.label ??
      entityLabels.find((row) => row.locale === "en" && row.kind === "label")?.label ??
      null
    );
  }

  private async resolveSeasonLabel(seasonId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ label: season.label })
      .from(season)
      .where(eq(season.id, seasonId))
      .limit(1);
    return row?.label ?? null;
  }

  async logUserAction(
    userId: string,
    jobId: string,
    action: VisionUserAction,
    userJerseyId?: string,
  ): Promise<boolean> {
    const [row] = await this.db
      .select({ id: visionLog.id, userId: visionLog.userId })
      .from(visionLog)
      .where(eq(visionLog.id, jobId))
      .limit(1);

    if (!row || row.userId !== userId) {
      return false;
    }

    await this.db
      .update(visionLog)
      .set({
        userAction: action,
        userJerseyId: userJerseyId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(visionLog.id, jobId));

    return true;
  }

  /**
   * Records the terminal userAction on a VisionLog row at Save time.
   * Server-side guarantee — does not rely on client follow-up logging.
   */
  async reconcileUserActionAtSave(
    userId: string,
    jobId: string,
    userJerseyId: string,
    selectedClubId: string | undefined,
    selectedNationalTeamId: string | undefined,
    selectedSeasonId: string,
    selectedKitType: KitType,
  ): Promise<void> {
    const job = await this.getJob(userId, jobId);
    if (!job || job.kind === "grouping") {
      return;
    }

    const resolved = resolveVisionSaveAction({
      status: job.status,
      suggestions: job.suggestions,
      selectedClubId,
      selectedNationalTeamId,
      selectedSeasonId,
      selectedKitType: selectedKitType,
    });

    await this.logUserAction(userId, jobId, resolved.action, userJerseyId);
  }

  /**
   * Snapshots suggested versus selected identity fields on the job after UserJersey commit.
   * Later PATCH of the live UserJersey must not rewrite this row (evalClass already set).
   */
  async persistVisionLabelAtSave(
    userId: string,
    jobId: string,
    userJerseyId: string,
    selected: PersistVisionLabelSelected,
  ): Promise<void> {
    const [row] = await this.db
      .select({
        id: visionLog.id,
        userId: visionLog.userId,
        kind: visionLog.kind,
        status: visionLog.status,
        evalClass: visionLog.evalClass,
        suggestedClubId: visionLog.suggestedClubId,
        suggestedNationalTeamId: visionLog.suggestedNationalTeamId,
        suggestedSeasonId: visionLog.suggestedSeasonId,
        suggestedCatalogKitId: visionLog.suggestedCatalogKitId,
        suggestedType: visionLog.suggestedType,
        suggestedPlayerId: visionLog.suggestedPlayerId,
        suggestedPatchId: visionLog.suggestedPatchId,
        visionRaw: visionLog.visionRaw,
        confidences: visionLog.confidences,
      })
      .from(visionLog)
      .where(eq(visionLog.id, jobId))
      .limit(1);

    if (!row || row.userId !== userId || row.kind !== "identity" || row.evalClass) {
      return;
    }

    const photoRows = await this.db
      .select({ objectKey: userJerseyPhoto.objectKey })
      .from(userJerseyPhoto)
      .where(eq(userJerseyPhoto.userJerseyId, userJerseyId));
    const photoKeys = photoRows.map((photo) => photo.objectKey);

    const selectedCatalogLabels = await this.loadSelectedCatalogLabels(selected);
    const clubHint = parseClubHintFromVisionRaw(row.visionRaw);
    const resolved = resolveIdentityJob({
      clubId: row.suggestedClubId ?? undefined,
      nationalTeamId: row.suggestedNationalTeamId ?? undefined,
      seasonId: row.suggestedSeasonId ?? undefined,
      catalogKitId: row.suggestedCatalogKitId ?? undefined,
      type: row.suggestedType ?? undefined,
      playerId: row.suggestedPlayerId ?? undefined,
      patchId: row.suggestedPatchId ?? undefined,
      clubHint,
      confidences: parseConfidences(row.confidences) ?? undefined,
      visionRaw: row.visionRaw ?? undefined,
    });

    const scored = classifyVisionEval({
      status: row.status,
      suggested: {
        clubId: row.suggestedClubId ?? undefined,
        nationalTeamId: row.suggestedNationalTeamId ?? undefined,
        seasonId: row.suggestedSeasonId ?? undefined,
        type: row.suggestedType ?? undefined,
        catalogKitId: row.suggestedCatalogKitId ?? undefined,
        playerId: row.suggestedPlayerId ?? undefined,
        patchId: row.suggestedPatchId ?? undefined,
      },
      selected: {
        clubId: selected.clubId,
        nationalTeamId: selected.nationalTeamId,
        seasonId: selected.seasonId,
        type: selected.type,
        catalogKitId: selected.catalogKitId ?? undefined,
        playerId: selected.playerId,
        patchId: selected.patchId,
      },
      catalogMiss: resolved.catalogMiss,
      zeroKitHits: parseZeroKitHits(row.visionRaw),
      entityHints: parseVisionEvalHints(row.visionRaw),
      selectedCatalogLabels,
    });

    await this.db
      .update(visionLog)
      .set({
        selectedClubId: selected.clubId ?? null,
        selectedNationalTeamId: selected.nationalTeamId ?? null,
        selectedSeasonId: selected.seasonId,
        selectedType: selected.type,
        selectedCatalogKitId: selected.catalogKitId ?? null,
        selectedPlayerId: selected.playerId ?? null,
        selectedPatchId: selected.patchId ?? null,
        evalClass: scored.evalClass,
        fieldHits: JSON.stringify(scored.fieldHits),
        photoKeys: JSON.stringify(photoKeys),
        userJerseyId,
        updatedAt: new Date(),
      })
      .where(and(eq(visionLog.id, jobId), isNull(visionLog.evalClass)));

    const proposal = proposeVisionImprove({
      evalClass: scored.evalClass,
      suggested: {
        clubId: row.suggestedClubId ?? undefined,
        nationalTeamId: row.suggestedNationalTeamId ?? undefined,
        seasonId: row.suggestedSeasonId ?? undefined,
        type: row.suggestedType ?? undefined,
        catalogKitId: row.suggestedCatalogKitId ?? undefined,
        playerId: row.suggestedPlayerId ?? undefined,
        patchId: row.suggestedPatchId ?? undefined,
      },
      selected: {
        clubId: selected.clubId,
        nationalTeamId: selected.nationalTeamId,
        seasonId: selected.seasonId,
        type: selected.type,
        catalogKitId: selected.catalogKitId ?? undefined,
        playerId: selected.playerId,
        patchId: selected.patchId,
      },
      entityHints: parseVisionEvalHints(row.visionRaw),
      selectedCatalogLabels,
    });
    if (proposal) {
      try {
        await this.upsertVisionImprove(proposal);
      } catch (error) {
        this.logger.error(
          "Vision improve upsert failed after Vision label persist",
          error instanceof Error ? error.stack : undefined,
        );
      }
    }
  }

  private async upsertVisionImprove(proposal: VisionImproveProposal): Promise<void> {
    await this.db
      .insert(visionImprove)
      .values({
        kind: proposal.kind,
        status: "proposed",
        count: 1,
        fingerprint: proposal.fingerprint,
        text: proposal.text ?? null,
        entityType: proposal.entityType ?? null,
        entityId: proposal.entityId ?? null,
        field: proposal.field ?? null,
      })
      .onConflictDoUpdate({
        target: visionImprove.fingerprint,
        set: {
          count: sql`${visionImprove.count} + 1`,
          updatedAt: new Date(),
        },
      });
  }

  private async loadSelectedCatalogLabels(selected: {
    clubId?: string;
    nationalTeamId?: string;
    playerId?: string;
    patchId?: string;
  }): Promise<VisionEvalEntityHints> {
    const entityIds: Array<{
      entityType: "club" | "national_team" | "player" | "patch";
      entityId: string;
    }> = [];
    if (selected.clubId) {
      entityIds.push({ entityType: "club", entityId: selected.clubId });
    }
    if (selected.nationalTeamId) {
      entityIds.push({ entityType: "national_team", entityId: selected.nationalTeamId });
    }
    if (selected.playerId) {
      entityIds.push({ entityType: "player", entityId: selected.playerId });
    }
    if (selected.patchId) {
      entityIds.push({ entityType: "patch", entityId: selected.patchId });
    }

    if (entityIds.length === 0) {
      return {};
    }

    const catalogKinds: LabelKind[] = ["label", "alias"];
    const rows = await this.db
      .select({
        entityType: catalogLabel.entityType,
        text: catalogLabel.text,
      })
      .from(catalogLabel)
      .where(
        and(
          inArray(
            catalogLabel.entityType,
            entityIds.map((entity) => entity.entityType),
          ),
          inArray(
            catalogLabel.entityId,
            entityIds.map((entity) => entity.entityId),
          ),
          inArray(catalogLabel.kind, catalogKinds),
        ),
      );

    const grouped: VisionEvalEntityHints = {};
    for (const row of rows) {
      const text = row.text?.trim();
      if (!text) {
        continue;
      }
      if (row.entityType === "club" || row.entityType === "national_team") {
        grouped.side = [...(grouped.side ?? []), text];
      } else if (row.entityType === "player") {
        grouped.player = [...(grouped.player ?? []), text];
      } else if (row.entityType === "patch") {
        grouped.patch = [...(grouped.patch ?? []), text];
      }
    }
    return grouped;
  }
}
