import type { Db } from "@kit/db";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  VisionAdapter,
  VisionGroupingInferenceResult,
  VisionInferenceResult,
} from "../../dist/vision/vision.adapter.js";
import {
  apiProcess,
  COLLECTOR_ID,
  freshDatabase,
  never,
  openTestDb,
  queueRow,
  sharedInfra,
  statuses,
} from "./vision-queue-harness.js";

const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

/**
 * Counts the provider calls of each job type that run at once. A call of a type in `hold` waits
 * until the test lets go; the others answer at once.
 */
class TypedVision implements VisionAdapter {
  readonly active = { identify: 0, group: 0 };
  readonly most = { identify: 0, group: 0 };
  readonly calls = { identify: 0, group: 0 };
  /** The most calls of both types seen running at the same moment. */
  overlap = 0;
  private letGo: () => void = () => undefined;
  private readonly released = new Promise<void>((resolve) => {
    this.letGo = resolve;
  });

  constructor(
    private readonly hold: {
      identify?: "until-released" | "forever";
      group?: "until-released" | "forever";
    },
  ) {}

  release(): void {
    this.letGo();
  }

  private async run(type: "identify" | "group"): Promise<void> {
    this.calls[type] += 1;
    this.active[type] += 1;
    this.most[type] = Math.max(this.most[type], this.active[type]);
    this.overlap = Math.max(this.overlap, Math.min(this.active.identify, this.active.group));
    try {
      const hold = this.hold[type];
      if (hold === "forever") {
        await never();
      } else if (hold === "until-released") {
        await this.released;
      }
    } finally {
      this.active[type] -= 1;
    }
  }

  async infer(): Promise<VisionInferenceResult | null> {
    await this.run("identify");
    return { type: "home", confidences: { overall: 90, kitType: 90 } };
  }

  async inferGrouping(): Promise<VisionGroupingInferenceResult | null> {
    await this.run("group");
    return { groups: [{ photoIds: ["a", "b"], confidence: 90 }] };
  }
}

describe("the two Vision job types on one queue", () => {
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

  async function queueIdentify(api: ReturnType<typeof apiProcess>): Promise<string> {
    const jobId = await api.vision.createJob(COLLECTOR_ID);
    await api.queue.enqueue({
      jobId,
      userId: COLLECTOR_ID,
      kind: "identity",
      identityPhotos: [{ bytes: PHOTO }],
    });
    return jobId;
  }

  async function queueGroup(api: ReturnType<typeof apiProcess>): Promise<string> {
    const jobId = await api.vision.createJob(COLLECTOR_ID, { kind: "grouping" });
    await api.queue.enqueue({
      jobId,
      userId: COLLECTOR_ID,
      kind: "grouping",
      groupingPhotos: [
        { photoId: "a", bytes: PHOTO },
        { photoId: "b", bytes: PHOTO },
      ],
    });
    return jobId;
  }

  it("claims and counts each type on its own: a limit of one each runs one of each at once", async () => {
    const adapter = new TypedVision({ identify: "until-released", group: "until-released" });
    const api = apiProcess(db, adapter, sharedInfra(), {
      concurrency: 4,
      types: { identify: { limit: 1 }, group: { limit: 1 } },
    });
    stops.push(() => api.queue.stop());
    for (let index = 0; index < 3; index += 1) {
      await queueIdentify(api);
      await queueGroup(api);
    }
    api.queue.start();

    await vi.waitFor(() => {
      expect(adapter.active).toEqual({ identify: 1, group: 1 });
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(adapter.most).toEqual({ identify: 1, group: 1 });

    adapter.release();
    await vi.waitFor(async () => {
      expect((await statuses(db)).filter((row) => row.status === "pending")).toEqual([]);
    });
    expect(adapter.calls).toEqual({ identify: 3, group: 3 });
    expect(adapter.most).toEqual({ identify: 1, group: 1 });
  });

  it("does not let a type at its limit keep the other type from being claimed", async () => {
    // Every group call hangs, and the group type may hold only one: the reads still all run.
    const adapter = new TypedVision({ group: "forever" });
    const api = apiProcess(db, adapter, sharedInfra(), {
      concurrency: 2,
      types: { group: { limit: 1 } },
    });
    stops.push(() => api.queue.stop({ drain: false }));
    const groups = [await queueGroup(api), await queueGroup(api), await queueGroup(api)];
    const reads: string[] = [];
    for (let index = 0; index < 5; index += 1) {
      reads.push(await queueIdentify(api));
    }
    api.queue.start();

    await vi.waitFor(async () => {
      for (const read of reads) {
        expect((await queueRow(db, read)).status).toBe("ready");
      }
    });
    expect(adapter.calls.group).toBe(1);
    expect(adapter.most.identify).toBe(1);
    const waiting = await Promise.all(groups.map((group) => queueRow(db, group)));
    expect(waiting.filter((row) => row.lockedUntil === null)).toHaveLength(2);
  });

  it("gives each type its own lease, and takes a job back when its own lease has run out", async () => {
    const shared = sharedInfra();
    const hanging = new TypedVision({ identify: "forever", group: "forever" });
    const first = apiProcess(db, hanging, shared, {
      types: { identify: { leaseMs: 60_000 }, group: { leaseMs: 180_000 } },
    });
    const read = await queueIdentify(first);
    const group = await queueGroup(first);
    first.queue.start();
    await vi.waitFor(async () => {
      expect((await queueRow(db, read)).lockedUntil).not.toBeNull();
      expect((await queueRow(db, group)).lockedUntil).not.toBeNull();
    });
    const now = shared.clock.now().getTime();
    expect((await queueRow(db, read)).lockedUntil?.getTime()).toBe(now + 60_000);
    expect((await queueRow(db, group)).lockedUntil?.getTime()).toBe(now + 180_000);
    await first.queue.stop({ drain: false });

    // Past the read's lease, not the group's: only the read is taken by the next process.
    shared.clock.advance(60_001);
    const steady = new TypedVision({});
    const second = apiProcess(db, steady, shared, {
      types: { identify: { leaseMs: 60_000 }, group: { leaseMs: 180_000 } },
    });
    stops.push(() => second.queue.stop());
    second.queue.start();
    await vi.waitFor(async () => {
      expect((await queueRow(db, read)).status).toBe("ready");
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(steady.calls.group).toBe(0);
    expect((await queueRow(db, group)).status).toBe("pending");

    shared.clock.advance(120_000);
    await vi.waitFor(async () => {
      expect((await queueRow(db, group)).status).toBe("ready");
    });
  });
});
