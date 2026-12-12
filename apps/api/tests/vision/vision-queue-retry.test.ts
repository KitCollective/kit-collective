import type { Db } from "@kit/db";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { VISION_READ_ATTEMPTS, VisionTransientError } from "../../dist/vision/vision-read-retry.js";
import {
  apiProcess,
  breathe,
  COLLECTOR_ID,
  FakeVision,
  feedPhotos,
  freshDatabase,
  openTestDb,
  queueRow,
  sharedInfra,
} from "./vision-queue-harness.js";

const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const PAUSE_MS = 60_000;

const refused = (status: number) => new VisionTransientError(`HTTP ${status}`, { status });

type Api = ReturnType<typeof apiProcess>;

async function queueIdentity({ vision, queue }: Api): Promise<string> {
  const jobId = await vision.createJob(COLLECTOR_ID);
  await queue.enqueue({
    jobId,
    userId: COLLECTOR_ID,
    kind: "identity",
    identityPhotos: [{ bytes: PHOTO }],
  });
  return jobId;
}

/** The three kinds of work the pool runs; each is queued the way its endpoint queues it. */
const KINDS: Array<{
  name: string;
  failOn: "read" | "grouping";
  queue: (api: Api) => Promise<string>;
}> = [
  {
    name: "an identity read",
    failOn: "read",
    queue: queueIdentity,
  },
  {
    name: "an inline grouping",
    failOn: "grouping",
    queue: async ({ vision, queue }) => {
      const jobId = await vision.createJob(COLLECTOR_ID, { kind: "grouping" });
      await queue.enqueue({
        jobId,
        userId: COLLECTOR_ID,
        kind: "grouping",
        groupingPhotos: [
          { photoId: "a", bytes: PHOTO },
          { photoId: "b", bytes: PHOTO },
        ],
      });
      return jobId;
    },
  },
  {
    name: "a grouping fed in batches",
    failOn: "grouping",
    queue: (api) => feedPhotos(api, 4),
  },
];

describe("retrying a Vision job", () => {
  let db: Db;
  let close: () => Promise<void>;
  const stops: Array<() => Promise<void>> = [];

  beforeAll(() => {
    ({ db, close } = openTestDb());
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await freshDatabase(db);
  });

  afterEach(async () => {
    for (const stop of stops.splice(0)) {
      await stop();
    }
    vi.restoreAllMocks();
  });

  function start(adapter: FakeVision) {
    const shared = sharedInfra();
    const api = apiProcess(db, adapter, shared, { pauseMs: PAUSE_MS });
    stops.push(() => api.queue.stop());
    return { api, clock: shared.clock };
  }

  const calls = (adapter: FakeVision, on: "read" | "grouping") =>
    on === "read" ? adapter.reads : adapter.groupings;

  describe.each(KINDS)("$name", ({ failOn, queue }) => {
    it("is tried again after a backoff when the provider failed for now, and lands", async () => {
      const fail = (call: number) => {
        if (call === 1) {
          throw refused(503);
        }
      };
      const adapter = new FakeVision({ [failOn]: fail });
      const { api, clock } = start(adapter);
      const jobId = await queue(api);
      api.queue.start();

      await vi.waitFor(async () => {
        const row = await queueRow(db, jobId);
        expect(row).toMatchObject({ status: "pending", attempts: 1, lastError: "http_503" });
        expect(row.lockedUntil).toBeNull();
      });
      const row = await queueRow(db, jobId);
      // The first wait is 2 s; the jitter of the fixed random 0.5 is none.
      expect(row.nextRunAt?.getTime()).toBe(clock.now().getTime() + 2_000);
      await breathe();
      expect(calls(adapter, failOn)).toBe(1);

      clock.advance(2_000);
      await vi.waitFor(async () => {
        expect((await queueRow(db, jobId)).status).not.toBe("pending");
      });
      expect((await queueRow(db, jobId)).status).toBe("ready");
      expect(calls(adapter, failOn)).toBe(2);
    });

    it("ends failed with a code after its last try, with the wait doubling each time", async () => {
      const adapter = new FakeVision({
        [failOn]: () => {
          throw refused(503);
        },
      });
      const { api, clock } = start(adapter);
      const jobId = await queue(api);
      api.queue.start();

      const waits: number[] = [];
      for (let tries = 1; tries < VISION_READ_ATTEMPTS; tries += 1) {
        await vi.waitFor(async () => {
          expect((await queueRow(db, jobId)).attempts).toBe(tries);
          expect((await queueRow(db, jobId)).lockedUntil).toBeNull();
        });
        const wait =
          ((await queueRow(db, jobId)).nextRunAt?.getTime() ?? 0) - clock.now().getTime();
        waits.push(wait);
        clock.advance(wait);
      }
      await vi.waitFor(async () => {
        expect((await queueRow(db, jobId)).status).toBe("failed");
      });

      expect(waits).toEqual([2_000, 4_000, 8_000]);
      expect(await queueRow(db, jobId)).toMatchObject({
        status: "failed",
        attempts: VISION_READ_ATTEMPTS,
        lastError: "http_503",
        lockedUntil: null,
        nextRunAt: null,
      });
      expect(calls(adapter, failOn)).toBe(VISION_READ_ATTEMPTS);
    });

    it("ends failed at once, with a code, when it failed for a reason that will not pass", async () => {
      const adapter = new FakeVision({
        [failOn]: () => {
          throw new Error("the model answer broke the parser");
        },
      });
      const { api } = start(adapter);
      const jobId = await queue(api);
      api.queue.start();

      await vi.waitFor(async () => {
        expect((await queueRow(db, jobId)).status).toBe("failed");
      });
      expect(await queueRow(db, jobId)).toMatchObject({ attempts: 1, lastError: "error" });
      expect(calls(adapter, failOn)).toBe(1);
    });
  });

  describe.each([402, 429])("when the provider answers HTTP %i", (status) => {
    it("does not spend the job's tries, however often it comes", async () => {
      // Refused more times than the job has tries, then answered.
      const refusals = VISION_READ_ATTEMPTS + 2;
      const adapter = new FakeVision({
        read: (read) => {
          if (read <= refusals) {
            throw refused(status);
          }
        },
      });
      const { api, clock } = start(adapter);
      const jobId = await queueIdentity(api);
      api.queue.start();

      for (let refusal = 1; refusal <= refusals; refusal += 1) {
        await vi.waitFor(async () => {
          expect(adapter.reads).toBe(refusal);
          expect((await queueRow(db, jobId)).lockedUntil).toBeNull();
        });
        expect(await queueRow(db, jobId)).toMatchObject({
          status: "pending",
          attempts: 0,
          lastError: `http_${status}`,
        });
        clock.advance(PAUSE_MS);
      }

      await vi.waitFor(async () => {
        expect((await queueRow(db, jobId)).status).toBe("ready");
      });
    });

    it("pauses claiming: no job is claimed until the pause has passed", async () => {
      const adapter = new FakeVision({
        read: (read) => {
          if (read === 1) {
            throw refused(status);
          }
        },
      });
      const { api, clock } = start(adapter);
      const first = await queueIdentity(api);
      api.queue.start();
      await vi.waitFor(async () => {
        expect((await queueRow(db, first)).lastError).toBe(`http_${status}`);
      });

      const second = await queueIdentity(api);
      await breathe();
      expect(adapter.reads).toBe(1);
      expect(await queueRow(db, second)).toMatchObject({ status: "pending", attempts: 0 });

      clock.advance(PAUSE_MS - 1);
      await breathe();
      expect(adapter.reads).toBe(1);

      clock.advance(1);
      await vi.waitFor(async () => {
        expect((await queueRow(db, first)).status).toBe("ready");
        expect((await queueRow(db, second)).status).toBe("ready");
      });
    });
  });
});
