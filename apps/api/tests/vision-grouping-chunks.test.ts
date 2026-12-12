import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VISION_GROUPING_CHUNK_SIZE } from "@kit/api-contract";
import { createDb, type Db, resetDatabase, user } from "@kit/db";
import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PushGate } from "../dist/notify/push/push-gate.service.js";
import { SortingNoticeService } from "../dist/notify/push/sorting-notice.service.js";
import { VisionService } from "../dist/vision/vision.service.js";
import { GeminiVisionAdapter } from "../src/vision/gemini-vision.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

// `tests/setup.ts` refuses anything but a local, resettable test database.
const DATABASE_URL = process.env.API_TEST_DATABASE_URL ?? "";

const COLLECTOR_ID = "5b0d7f3e-2c41-4f0a-8e8e-6a1f2b3c4d5e";

type Group = { photoIds: string[]; confidence: number };

/** What one model call was shown: the photoIds it had images for and the shirts it was told about. */
type SeenCall = { photoIds: string[]; priorGroups: string[][] };

function photos(count: number) {
  return Array.from({ length: count }, () => ({
    photoId: randomUUID(),
    bytes: new Uint8Array(64).fill(7),
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The text parts of the user message the adapter sent. */
function userTexts(body: unknown): string[] {
  const messages = isRecord(body) && Array.isArray(body.messages) ? body.messages : [];
  const user = messages.find((message) => isRecord(message) && message.role === "user");
  const content = isRecord(user) && Array.isArray(user.content) ? user.content : [];
  return content.flatMap((part) =>
    isRecord(part) && part.type === "text" && typeof part.text === "string" ? [part.text] : [],
  );
}

function readCall(init: RequestInit | undefined): SeenCall {
  const texts = userTexts(JSON.parse(String(init?.body)));
  const photoIds = texts
    .filter((text) => text.startsWith("photoId: "))
    .map((text) => text.slice("photoId: ".length));
  const prompt = texts[0] ?? "";
  const priorGroups = [...prompt.matchAll(/^\d+\. (.+)$/gm)].map((match) =>
    (match[1] ?? "").split(", "),
  );
  return { photoIds, priorGroups };
}

type Answer = Group[] | "hang" | { status: number } | "garbage";

/**
 * Stands in for OpenRouter. `answer` decides each call by what it was shown; the default
 * keeps prior shirts whole and gives every new photo its own shirt.
 */
function stubModel(answer?: (call: SeenCall, index: number) => Answer) {
  const calls: SeenCall[] = [];
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const call = readCall(init);
    const index = calls.length;
    calls.push(call);
    const reply = answer?.(call, index) ?? eachOnItsOwn(call);
    if (reply === "hang") {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    }
    if (reply === "garbage") {
      return new Response(JSON.stringify({ choices: [{ message: { content: "not json" } }] }));
    }
    if (!Array.isArray(reply)) {
      return new Response("{}", { status: reply.status });
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ groups: reply }) } }],
      }),
    );
  });
  return calls;
}

function eachOnItsOwn(call: SeenCall): Group[] {
  const prior = new Set(call.priorGroups.flat());
  return [
    ...call.priorGroups.map((photoIds) => ({ photoIds, confidence: 0.9 })),
    ...call.photoIds
      .filter((photoId) => !prior.has(photoId))
      .map((photoId) => ({ photoIds: [photoId], confidence: 0.9 })),
  ];
}

function groupedIds(groups: Group[]): string[] {
  return groups.flatMap((group) => group.photoIds);
}

describe("Vision grouping of a large bulk add", () => {
  const originalEnv = { ...process.env };
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.OPENROUTER_VISION_API_KEY = "sk-or-vision-test";
    warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // SAFETY: grouping never reads the catalog, so the adapter needs no database.
  const adapter = (options?: { groupingChunkTimeoutMs?: number }) =>
    new GeminiVisionAdapter({} as Db, options);

  it("asks about a hundred photos in small calls and groups every one of them", async () => {
    const input = photos(104);
    const calls = stubModel();

    const result = await adapter().inferGrouping(input);

    expect(calls.length).toBeGreaterThan(1);
    for (const call of calls) {
      const prior = new Set(call.priorGroups.flat());
      const fresh = call.photoIds.filter((photoId) => !prior.has(photoId));
      expect(fresh.length).toBeLessThanOrEqual(VISION_GROUPING_CHUNK_SIZE);
    }
    const ids = groupedIds(result?.groups ?? []);
    expect(new Set(ids).size).toBe(104);
    expect(ids.length).toBe(104);
  });

  it("shows the next call the last shirt so a shirt split across two calls stays one pile", async () => {
    const input = photos(VISION_GROUPING_CHUNK_SIZE + 5);
    const lastOfFirst = input[VISION_GROUPING_CHUNK_SIZE - 1]?.photoId ?? "";
    const firstOfSecond = input[VISION_GROUPING_CHUNK_SIZE]?.photoId ?? "";
    const calls = stubModel((call, index) => {
      if (index === 0) {
        return eachOnItsOwn(call);
      }
      const [tail] = call.priorGroups;
      const rest = call.photoIds.filter(
        (photoId) => photoId !== firstOfSecond && !tail?.includes(photoId),
      );
      return [
        { photoIds: [...(tail ?? []), firstOfSecond], confidence: 0.8 },
        ...rest.map((photoId) => ({ photoIds: [photoId], confidence: 0.9 })),
      ];
    });

    const result = await adapter().inferGrouping(input);

    expect(calls[1]?.priorGroups).toContainEqual([lastOfFirst]);
    expect(calls[1]?.photoIds).toContain(lastOfFirst);
    const shirt = result?.groups.find((group) => group.photoIds.includes(lastOfFirst));
    expect(shirt?.photoIds).toEqual([lastOfFirst, firstOfSecond]);
    expect(shirt?.confidence).toBe(80);
    expect(groupedIds(result?.groups ?? []).length).toBe(input.length);
  });

  it("keeps the piles of calls that answered when one call times out", async () => {
    const input = photos(VISION_GROUPING_CHUNK_SIZE * 3);
    stubModel((call, index) => (index === 1 ? "hang" : eachOnItsOwn(call)));

    const result = await adapter({ groupingChunkTimeoutMs: 30 }).inferGrouping(input);

    const ids = new Set(groupedIds(result?.groups ?? []));
    expect(ids.has(input[0]?.photoId ?? "")).toBe(true);
    expect(ids.has(input[input.length - 1]?.photoId ?? "")).toBe(true);
    expect(ids.has(input[VISION_GROUPING_CHUNK_SIZE + 3]?.photoId ?? "")).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/timed out after 30 ms/));
  });

  it("says why a call gave nothing, without photo data", async () => {
    const input = photos(VISION_GROUPING_CHUNK_SIZE * 2);
    stubModel((_call, index) => (index === 0 ? { status: 429 } : "garbage"));

    const result = await adapter().inferGrouping(input);

    expect(result).toBeNull();
    const lines: string[] = warn.mock.calls.map((args: unknown[]) => String(args[0]));
    expect(lines.some((line) => /HTTP 429/.test(line))).toBe(true);
    expect(lines.some((line) => /unreadable answer/.test(line))).toBe(true);
    for (const line of lines) {
      for (const photo of input) {
        expect(line).not.toContain(photo.photoId);
      }
      expect(line).not.toMatch(/base64/);
    }
  });

  it("adds new photos to the collector's existing shirts in every call", async () => {
    const input = photos(VISION_GROUPING_CHUNK_SIZE + 2);
    const existing = [randomUUID(), randomUUID()];
    const lastPhoto = input[input.length - 1]?.photoId ?? "";
    const calls = stubModel((call, index) => {
      if (index === 0) {
        return eachOnItsOwn(call);
      }
      const prior = new Set(call.priorGroups.flat());
      return [
        ...call.priorGroups
          .filter((group) => group[0] !== existing[0])
          .map((photoIds) => ({ photoIds, confidence: 0.9 })),
        { photoIds: [...existing, lastPhoto], confidence: 0.75 },
        ...call.photoIds
          .filter((photoId) => !prior.has(photoId) && photoId !== lastPhoto)
          .map((photoId) => ({ photoIds: [photoId], confidence: 0.9 })),
      ];
    });

    const result = await adapter().inferGrouping(input, { priorGroups: [{ photoIds: existing }] });

    for (const call of calls) {
      expect(call.priorGroups).toContainEqual(existing);
    }
    const shirt = result?.groups.find((group) => group.photoIds.includes(lastPhoto));
    expect(shirt?.photoIds).toEqual([...existing, lastPhoto]);
    expect(groupedIds(result?.groups ?? []).filter((id) => id === existing[0])).toHaveLength(1);
  });
});

describe("a grouping job where one call fails", () => {
  const originalEnv = { ...process.env };
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(() => {
    const created = createDb(DATABASE_URL);
    db = created.db;
    close = () => created.pool.end();
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    process.env.OPENROUTER_VISION_API_KEY = "sk-or-vision-test";
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is ready with the piles that came back", async () => {
    await db
      .insert(user)
      .values({ id: COLLECTOR_ID, email: "g@example.com", handle: "g", passwordHash: "x" });
    const input = photos(VISION_GROUPING_CHUNK_SIZE * 2);
    stubModel((call, index) => (index === 1 ? "hang" : eachOnItsOwn(call)));
    // SAFETY: a job without a session never sends a push, so the gate is never asked.
    const notice = new SortingNoticeService(db, {} as PushGate);
    const service = new VisionService(
      db,
      new GeminiVisionAdapter(db, { groupingChunkTimeoutMs: 30 }),
      notice,
    );
    const jobId = await service.createJob(COLLECTOR_ID, { kind: "grouping" });

    await service.processJob(
      await service.storePhotos({
        jobId,
        userId: COLLECTOR_ID,
        kind: "grouping",
        groupingPhotos: input,
      }),
    );
    const job = await service.getJob(COLLECTOR_ID, jobId);

    expect(job?.status).toBe("ready");
    const ids = groupedIds(
      (job?.grouping?.groups ?? []).map((group) => ({ ...group, confidence: 0 })),
    );
    expect(ids).toContain(input[0]?.photoId);
    expect(ids).not.toContain(input[input.length - 1]?.photoId);
  });

  it("shows the piles found so far while later calls are still running", async () => {
    await db
      .insert(user)
      .values({ id: COLLECTOR_ID, email: "g@example.com", handle: "g", passwordHash: "x" });
    const input = photos(VISION_GROUPING_CHUNK_SIZE * 2);
    let releaseSecond: () => void = () => undefined;
    const secondAsked = new Promise<void>((resolveAsked) => {
      vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
        const call = readCall(init);
        const firstCall = !call.priorGroups.length;
        if (!firstCall) {
          resolveAsked();
          await new Promise<void>((resolve) => {
            releaseSecond = resolve;
          });
        }
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ groups: eachOnItsOwn(call) }) } }],
          }),
        );
      });
    });
    // SAFETY: a job without a session never sends a push, so the gate is never asked.
    const notice = new SortingNoticeService(db, {} as PushGate);
    const service = new VisionService(db, new GeminiVisionAdapter(db), notice);
    const jobId = await service.createJob(COLLECTOR_ID, { kind: "grouping" });

    const processing = service.processJob(
      await service.storePhotos({
        jobId,
        userId: COLLECTOR_ID,
        kind: "grouping",
        groupingPhotos: input,
      }),
    );
    await secondAsked;
    const partial = await service.getJob(COLLECTOR_ID, jobId);
    releaseSecond();
    await processing;
    const done = await service.getJob(COLLECTOR_ID, jobId);

    expect(partial?.status).toBe("pending");
    const partialIds = groupedIds(
      (partial?.grouping?.groups ?? []).map((group) => ({ ...group, confidence: 0 })),
    );
    expect(partialIds).toEqual(
      input.slice(0, VISION_GROUPING_CHUNK_SIZE).map((photo) => photo.photoId),
    );
    expect(done?.status).toBe("ready");
    expect(done?.grouping?.groups.flatMap((group) => group.photoIds)).toHaveLength(input.length);
  });

  it("gives an old app nothing new: a job with no piles yet is pending without grouping", async () => {
    await db
      .insert(user)
      .values({ id: COLLECTOR_ID, email: "g@example.com", handle: "g", passwordHash: "x" });
    // SAFETY: getJob on a grouping job never asks the push gate.
    const notice = new SortingNoticeService(db, {} as PushGate);
    const service = new VisionService(db, new GeminiVisionAdapter(db), notice);
    const jobId = await service.createJob(COLLECTOR_ID, { kind: "grouping" });

    const job = await service.getJob(COLLECTOR_ID, jobId);

    expect(job).toEqual({ jobId, status: "pending", kind: "grouping" });
  });
});
