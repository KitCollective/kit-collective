import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createLogger } from "../../src/log.js";
import {
  type CardChannel,
  createHubWatch,
  POLL_EVERY_MS,
  SILENT_FOR_MS,
  WARN_BEFORE_END_MS,
} from "../../src/status/hub-watch.js";
import { openStore } from "../../src/store.js";
import { createT3Client } from "../../src/t3-client/client.js";
import { fakeClock } from "../support/clock.js";
import { fakeHub } from "../support/t3-hub.js";

const START = new Date("2026-12-12T09:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

interface Posted {
  ts: string;
  text: string;
}

function setup(options: { tokenEndsAt?: Date; dbPath?: string } = {}) {
  const hub = fakeHub();
  const clock = fakeClock(START);
  const lines: string[] = [];
  const log = createLogger({ sink: (line) => lines.push(line), secrets: [], clock });
  const client = createT3Client({ transport: hub, mode: "read", projectId: "p", timeoutMs: 1_000 });
  const store = openStore(options.dbPath ?? ":memory:", clock);
  const posted: Posted[] = [];
  const updated: Posted[] = [];
  let failPost = false;
  const channel: CardChannel = {
    postCard: async (card) => {
      if (failPost) throw new Error("slack down");
      const ts = `ts-${posted.length + 1}`;
      posted.push({ ts, text: card.text });
      return ts;
    },
    updateCard: async (ts, card) => {
      updated.push({ ts, text: card.text });
    },
  };
  const watch = createHubWatch({ client, clock, log, store, tokenEndsAt: options.tokenEndsAt });
  return {
    hub,
    clock,
    lines,
    store,
    posted,
    updated,
    watch,
    channel,
    failPosts: (on: boolean) => {
      failPost = on;
    },
    /** One poll per minute for `minutes` minutes, the first one now. */
    async tickFor(minutes: number) {
      for (let minute = 0; minute <= minutes; minute++) {
        await watch.tick();
        clock.advance(MINUTE);
      }
    },
  };
}

/** A tick needs a channel: start() sets it, with a timer the test never lets run. */
async function attached(world: ReturnType<typeof setup>) {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const running = world.watch.start(world.channel);
  // start() ticks once at once; let that finish before the test moves the clock.
  await vi.advanceTimersByTimeAsync(0);
  return running;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("the Problem card for a silent hub", () => {
  test("ten minutes without an answer give one Problem card, not one per poll", async () => {
    const world = setup();
    const running = await attached(world);
    world.hub.goDown();

    await world.tickFor(25);

    expect(world.posted).toHaveLength(1);
    expect(world.posted[0]?.text).toBe("Problem: Macen svarer ikke.");
    running.stop();
  });

  test("no card before the tenth minute of silence", async () => {
    const world = setup();
    const running = await attached(world);
    world.hub.goDown();

    await world.tickFor(9);

    expect(world.posted).toEqual([]);
    running.stop();
  });

  test("the card is edited in place when the hub answers again, and posted anew in a later outage", async () => {
    const world = setup();
    const running = await attached(world);
    world.hub.goDown();
    await world.tickFor(12);
    world.hub.up();

    await world.tickFor(1);

    expect(world.posted).toHaveLength(1);
    expect(world.updated).toEqual([{ ts: "ts-1", text: "Problem: Macen svarer igen." }]);

    world.hub.goDown();
    await world.tickFor(12);
    expect(world.posted).toHaveLength(2);
    running.stop();
  });

  test("a short outage that ends before ten minutes posts nothing", async () => {
    const world = setup();
    const running = await attached(world);
    world.hub.goDown();
    await world.tickFor(5);
    world.hub.up();

    await world.tickFor(20);

    expect(world.posted).toEqual([]);
    expect(world.updated).toEqual([]);
    running.stop();
  });

  test("a hub that answers with an error is not silent", async () => {
    const world = setup();
    const running = await attached(world);
    world.hub.failTools();

    await world.tickFor(30);

    expect(world.posted).toEqual([]);
    running.stop();
  });

  test("a status read that found the hub silent counts toward the ten minutes", async () => {
    const world = setup();
    const running = await attached(world);
    world.hub.up();
    world.watch.observe(false);
    world.clock.advance(SILENT_FOR_MS);
    world.hub.goDown();

    await world.watch.tick();

    expect(world.posted).toHaveLength(1);
    running.stop();
  });

  test("a Slack call that fails is logged and tried again at the next poll", async () => {
    const world = setup();
    const running = await attached(world);
    world.hub.goDown();
    world.failPosts(true);
    await world.tickFor(11);
    expect(world.posted).toEqual([]);
    expect(world.lines.some((line) => line.includes("t3 watch card failed"))).toBe(true);

    world.failPosts(false);
    await world.tickFor(1);

    expect(world.posted).toHaveLength(1);
    running.stop();
  });

  test("nothing is posted before a channel is attached, and nothing throws", async () => {
    const world = setup();
    world.hub.goDown();

    await expect(world.tickFor(15)).resolves.toBeUndefined();

    expect(world.posted).toEqual([]);
  });
});

describe("the Dit skridt card before the sign-in ends", () => {
  const ENDS = new Date(START.getTime() + 30 * DAY);

  test("appears five days before the end, and not before", async () => {
    const world = setup({ tokenEndsAt: ENDS });
    const running = await attached(world);

    world.clock.set(new Date(ENDS.getTime() - WARN_BEFORE_END_MS - MINUTE));
    await world.watch.tick();
    expect(world.posted).toEqual([]);

    world.clock.set(new Date(ENDS.getTime() - WARN_BEFORE_END_MS));
    await world.watch.tick();
    expect(world.posted.map((card) => card.text)).toEqual([
      "Dit skridt: T3-adgangen slutter om 5 dage. Udsted en ny på Macen og læg den ind, hvor Sam læser den.",
    ]);
    running.stop();
  });

  test("is posted once, however often the hub is polled", async () => {
    const world = setup({ tokenEndsAt: ENDS });
    const running = await attached(world);
    world.clock.set(new Date(ENDS.getTime() - 4 * DAY));

    await world.tickFor(10);

    expect(world.posted).toHaveLength(1);
    running.stop();
  });

  test("a Sam that starts again does not post the warning again, but still says when the sign-in ends", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sam-expiry-"));
    try {
      const dbPath = join(dir, "sam.sqlite");
      const first = setup({ tokenEndsAt: ENDS, dbPath });
      const runningFirst = await attached(first);
      first.clock.set(new Date(ENDS.getTime() - 4 * DAY));
      await first.watch.tick();
      expect(first.posted).toHaveLength(1);
      runningFirst.stop();
      first.store.close();

      const second = setup({ tokenEndsAt: ENDS, dbPath });
      const runningSecond = await attached(second);
      second.clock.set(new Date(ENDS.getTime() - 3 * DAY));
      await second.watch.tick();
      expect(second.posted).toEqual([]);

      // The first Sam's message is not known to this one, so a new card says the sign-in ended: once.
      second.clock.set(new Date(ENDS.getTime() + MINUTE));
      await second.watch.tick();
      await second.watch.tick();
      expect(second.posted.map((card) => card.text)).toEqual([
        "Dit skridt: T3-adgangen er udløbet. Udsted en ny på Macen og læg den ind, hvor Sam læser den.",
      ]);
      expect(second.updated).toEqual([]);

      runningSecond.stop();
      second.store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("is edited in place when the sign-in has ended", async () => {
    const world = setup({ tokenEndsAt: ENDS });
    const running = await attached(world);
    world.clock.set(new Date(ENDS.getTime() - DAY));
    await world.watch.tick();
    expect(world.posted[0]?.text).toContain("om 1 dag.");

    world.clock.set(new Date(ENDS.getTime() + MINUTE));
    await world.watch.tick();
    await world.watch.tick();

    expect(world.updated).toEqual([
      {
        ts: "ts-1",
        text: "Dit skridt: T3-adgangen er udløbet. Udsted en ny på Macen og læg den ind, hvor Sam læser den.",
      },
    ]);
    running.stop();
  });

  test("no end date, no card", async () => {
    const world = setup();
    const running = await attached(world);
    world.clock.set(new Date(START.getTime() + 400 * DAY));

    await world.watch.tick();

    expect(world.posted).toEqual([]);
    running.stop();
  });

  test("a card is posted even when the hub is silent, and the Problem card does not hide it", async () => {
    const world = setup({ tokenEndsAt: ENDS });
    const running = await attached(world);
    world.hub.goDown();
    world.clock.set(new Date(ENDS.getTime() - 4 * DAY));
    await world.watch.tick();
    world.clock.advance(SILENT_FOR_MS);

    await world.watch.tick();

    expect(world.posted.map((card) => card.text.split(":")[0])).toEqual(["Dit skridt", "Problem"]);
    running.stop();
  });
});

describe("start", () => {
  test("polls on a timer and stops when asked", async () => {
    const world = setup();
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const running = world.watch.start(world.channel);
    await vi.advanceTimersByTimeAsync(0);
    const first = world.hub.toolNames.length;

    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 3);
    const during = world.hub.toolNames.length;
    running.stop();
    await vi.advanceTimersByTimeAsync(POLL_EVERY_MS * 3);

    expect(first).toBe(1);
    expect(during).toBe(4);
    expect(world.hub.toolNames.length).toBe(during);
  });

  test("asks the hub only with the list tool, one thread", async () => {
    const world = setup();
    const running = await attached(world);

    expect(world.hub.calls).toEqual([
      { name: "t3_thread_list", args: { projectId: "p", limit: 1 } },
    ]);
    running.stop();
  });
});
