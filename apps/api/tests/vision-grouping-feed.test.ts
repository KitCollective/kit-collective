import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VISION_GROUPING_CHUNK_SIZE } from "@kit/api-contract";
import { createDb, type Db, resetDatabase, user } from "@kit/db";
import { Logger } from "@nestjs/common";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryObjectStore } from "../dist/collection/object-store.js";
import type { PushGate } from "../dist/notify/push/push-gate.service.js";
import { SortingNoticeService } from "../dist/notify/push/sorting-notice.service.js";
import {
  GroupingFeedRefusal,
  type VisionJobPayload,
  VisionService,
} from "../dist/vision/vision.service.js";
import { nextGroupingChunk } from "../dist/vision/vision-grouping-chunks.js";
import { GeminiVisionAdapter } from "../src/vision/gemini-vision.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

// `tests/setup.ts` refuses anything but a local, resettable test database.
const DATABASE_URL = process.env.API_TEST_DATABASE_URL ?? "";

const COLLECTOR_ID = "6c1e8a4f-3d52-4b1a-9f9f-7b2a3c4d5e6f";

type Group = { photoIds: string[]; confidence: number };

/** What one model call was shown: photoIds it had images for, shirts it was told about, images. */
type SeenCall = { photoIds: string[]; priorGroups: string[][]; images: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readCall(init: RequestInit | undefined): SeenCall {
  const body: unknown = JSON.parse(String(init?.body));
  const messages = isRecord(body) && Array.isArray(body.messages) ? body.messages : [];
  const userMessage = messages.find((message) => isRecord(message) && message.role === "user");
  const content =
    isRecord(userMessage) && Array.isArray(userMessage.content) ? userMessage.content : [];
  const texts = content.flatMap((part) =>
    isRecord(part) && part.type === "text" && typeof part.text === "string" ? [part.text] : [],
  );
  const images = [...String(init?.body).matchAll(/base64,([A-Za-z0-9+/=]+)/g)].map(
    (match) => match[1] ?? "",
  );
  const photoIds = texts
    .filter((text) => text.startsWith("photoId: "))
    .map((text) => text.slice("photoId: ".length));
  const priorGroups = [...(texts[0] ?? "").matchAll(/^\d+\. (.+)$/gm)].map((match) =>
    (match[1] ?? "").split(", "),
  );
  return { photoIds, priorGroups, images };
}

/** Stands in for OpenRouter: new photos two by two make one shirt, prior shirts stay whole. */
function stubModel() {
  const calls: SeenCall[] = [];
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const call = readCall(init);
    calls.push(call);
    const prior = new Set(call.priorGroups.flat());
    const fresh = call.photoIds.filter((photoId) => !prior.has(photoId));
    const groups: Group[] = call.priorGroups.map((photoIds) => ({ photoIds, confidence: 0.9 }));
    for (let index = 0; index < fresh.length; index += 2) {
      groups.push({ photoIds: fresh.slice(index, index + 2), confidence: 0.9 });
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { content: JSON.stringify({ groups }) } }] }),
    );
  });
  return calls;
}

/** An upload the size the phone sends: 1536 px on the long edge. */
let upload: Uint8Array;

function photos(count: number) {
  return Array.from({ length: count }, () => ({ photoId: randomUUID(), bytes: upload }));
}

describe("the next call of a grouping job fed in batches", () => {
  it("waits until a chunk is full, and takes the rest once the job is finished", () => {
    expect(nextGroupingChunk({ photoCount: 19, consumed: 0, finished: false })).toBeNull();
    expect(nextGroupingChunk({ photoCount: 23, consumed: 0, finished: false })).toEqual({
      start: 0,
      end: VISION_GROUPING_CHUNK_SIZE,
    });
    expect(nextGroupingChunk({ photoCount: 23, consumed: 20, finished: false })).toBeNull();
    expect(nextGroupingChunk({ photoCount: 23, consumed: 20, finished: true })).toEqual({
      start: 20,
      end: 23,
    });
    expect(nextGroupingChunk({ photoCount: 23, consumed: 23, finished: true })).toBeNull();
  });
});

describe("a grouping job fed in batches", () => {
  const originalEnv = { ...process.env };
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const created = createDb(DATABASE_URL);
    db = created.db;
    close = () => created.pool.end();
    upload = new Uint8Array(
      await sharp({ create: { width: 1536, height: 1152, channels: 3, background: "#123456" } })
        .jpeg()
        .toBuffer(),
    );
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    await db
      .insert(user)
      .values({ id: COLLECTOR_ID, email: "f@example.com", handle: "f", passwordHash: "x" });
    process.env.OPENROUTER_VISION_API_KEY = "sk-or-vision-test";
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function service() {
    const store = createMemoryObjectStore();
    // SAFETY: a job without a session never sends a push, so the gate is never asked.
    const notice = new SortingNoticeService(db, {} as PushGate);
    const vision = new VisionService(db, new GeminiVisionAdapter(db), notice, store);
    // Stack reads wait here, so the stand-in model sees only grouping calls until `readStacks`.
    const reads: VisionJobPayload[] = [];
    vision.useQueue((payload) => reads.push(payload));
    const readStacks = async () => {
      for (const payload of reads.splice(0)) {
        await vision.processJob(payload);
      }
    };
    return { store, vision, readStacks };
  }

  /** What the queue runs after an append or a finish. */
  const step = (vision: VisionService, jobId: string) =>
    vision.processJob({ jobId, userId: COLLECTOR_ID, kind: "grouping", groupingFeed: true });

  it("sorts each full chunk as it arrives, never re-sorts it, and the rest at the end", async () => {
    const { store, vision, readStacks } = service();
    const calls = stubModel();
    const input = photos(VISION_GROUPING_CHUNK_SIZE + 5);
    const jobId = await vision.openGroupingFeed(COLLECTOR_ID, {});

    for (let start = 0; start < VISION_GROUPING_CHUNK_SIZE; start += 5) {
      expect(calls).toHaveLength(0);
      await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input.slice(start, start + 5));
      await step(vision, jobId);
    }
    expect(calls).toHaveLength(1);
    const firstChunk = input.slice(0, VISION_GROUPING_CHUNK_SIZE).map((photo) => photo.photoId);
    expect(calls[0]?.photoIds).toEqual(firstChunk);
    const sofar = await vision.getJob(COLLECTOR_ID, jobId);
    expect(sofar?.status).toBe("pending");
    const firstPiles = sofar?.grouping?.groups.map((group) => group.photoIds) ?? [];
    expect(firstPiles.flat()).toEqual(firstChunk);

    await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input.slice(VISION_GROUPING_CHUNK_SIZE));
    await step(vision, jobId);
    expect(calls).toHaveLength(1);

    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
    await step(vision, jobId);

    expect(calls).toHaveLength(2);
    const lastOfFirst = firstChunk[firstChunk.length - 1] ?? "";
    // The shirt the first call ended on is shown again, so a straddling shirt stays one pile.
    expect(calls[1]?.photoIds).toContain(lastOfFirst);
    const done = await vision.getJob(COLLECTOR_ID, jobId);
    expect(done?.status).toBe("ready");
    const finalPiles = done?.grouping?.groups.map((group) => group.photoIds) ?? [];
    for (const pile of firstPiles.filter((photoIds) => !photoIds.includes(lastOfFirst))) {
      expect(finalPiles).toContainEqual(pile);
    }
    expect(finalPiles.flat().sort()).toEqual(input.map((photo) => photo.photoId).sort());
    await readStacks();
    // The photos were kept only for grouping and reading the stacks.
    for (const photo of input) {
      expect(await store.objectExists(`vision-grouping/${jobId}/${photo.photoId}.jpg`)).toBe(false);
    }
  });

  it("shows a grouping call the photo at 384 px, though the upload is larger", async () => {
    const { vision } = service();
    const calls = stubModel();
    const jobId = await vision.openGroupingFeed(COLLECTOR_ID, {});
    await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, photos(2));
    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);
    await step(vision, jobId);

    const shown = calls[0]?.images[0] ?? "";
    const size = await sharp(Buffer.from(shown, "base64")).metadata();
    expect(Math.max(size.width ?? 0, size.height ?? 0)).toBe(384);
  });

  it("keeps a photo sent twice once, in its first place", async () => {
    const { vision } = service();
    stubModel();
    const input = photos(3);
    const jobId = await vision.openGroupingFeed(COLLECTOR_ID, {});

    expect(await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input.slice(0, 2))).toBe(2);
    expect(await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input.slice(1))).toBe(3);
  });

  it("refuses photos after finish, and photos for another collector's job", async () => {
    const { vision } = service();
    stubModel();
    const input = photos(2);
    const jobId = await vision.openGroupingFeed(COLLECTOR_ID, {});
    await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input);
    await vision.finishGroupingFeed(COLLECTOR_ID, jobId);

    await expect(vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input)).rejects.toBeInstanceOf(
      GroupingFeedRefusal,
    );
    await expect(vision.appendGroupingPhotos(randomUUID(), jobId, input)).rejects.toBeInstanceOf(
      GroupingFeedRefusal,
    );
  });

  it("goes on sorting from the piles a step left when a later step runs", async () => {
    const { vision } = service();
    const calls = stubModel();
    const input = photos(VISION_GROUPING_CHUNK_SIZE * 2);
    const jobId = await vision.openGroupingFeed(COLLECTOR_ID, {});

    await vision.appendGroupingPhotos(COLLECTOR_ID, jobId, input);
    await Promise.all([step(vision, jobId), step(vision, jobId)]);

    expect(calls).toHaveLength(2);
    const job = await vision.getJob(COLLECTOR_ID, jobId);
    expect(job?.grouping?.groups.flatMap((group) => group.photoIds)).toHaveLength(input.length);
  });
});
