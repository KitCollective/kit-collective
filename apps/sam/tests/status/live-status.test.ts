import { describe, expect, test } from "vitest";
import { createLogger } from "../../src/log.js";
import { statusAnswer } from "../../src/slack/status.js";
import { createLiveStatusSource, HubUnavailableError } from "../../src/status/live-status.js";
import { createT3Client } from "../../src/t3-client/client.js";
import { fakeClock } from "../support/clock.js";
import { fakeHub, type HubThread } from "../support/t3-hub.js";

const NOW = new Date("2026-12-12T12:00:00Z");
const PR = (number: number) => [
  { repository: "kitcollective/kit-collective", number, state: "open" },
];

function thread(id: string, status: string, extra: Partial<HubThread> = {}): HubThread {
  return {
    threadId: `mcp:${id}`,
    title: `Issue #${id}`,
    status,
    updatedAt: "2026-12-12T11:00:00Z",
    ...extra,
  };
}

function setup(threads: HubThread[] = []) {
  const hub = fakeHub(threads);
  const clock = fakeClock(NOW);
  const lines: string[] = [];
  const log = createLogger({ sink: (line) => lines.push(line), secrets: [], clock });
  const seen: boolean[] = [];
  const client = createT3Client({
    transport: hub,
    mode: "read",
    projectId: "project-kc",
    timeoutMs: 1_000,
    logger: log,
  });
  const status = createLiveStatusSource({
    client,
    clock,
    log,
    observer: { observe: (answered) => seen.push(answered) },
  });
  return { hub, clock, lines, status, seen };
}

describe("the three groups from live threads", () => {
  test("a waiting thread is in Venter på dig, a running one in Kører, a finished one in Færdigt siden sidst", async () => {
    const { status } = setup([
      thread("1", "waiting", { pullRequests: PR(11) }),
      thread("2", "running", { pullRequests: PR(12) }),
      thread("3", "starting"),
      thread("4", "completed", { pullRequests: PR(14) }),
      thread("5", "failed", { pullRequests: PR(15) }),
    ]);

    const result = await status.read();

    expect(result.needsYou).toEqual([
      {
        kind: "your-step",
        id: expect.stringMatching(/^[a-z0-9]{32}$/),
        pullRequest: { repo: "kitcollective/kit-collective", number: 11, title: "Issue #1" },
      },
    ]);
    expect(result.running.map((entry) => entry.pullRequest?.number)).toEqual([12, undefined]);
    expect(result.doneSinceLast).toEqual([
      { pullRequest: { repo: "kitcollective/kit-collective", number: 14, title: "Issue #4" } },
    ]);
  });

  test("a running thread with an open question moves to Venter på dig", async () => {
    const { status } = setup([
      thread("1", "running", { pullRequests: PR(11), questions: ["q1"] }),
      thread("2", "running", { pullRequests: PR(12) }),
    ]);

    const result = await status.read();

    expect(result.needsYou.map((entry) => entry.pullRequest?.number)).toEqual([11]);
    expect(result.running.map((entry) => entry.pullRequest?.number)).toEqual([12]);
  });

  test("a finished thread counts once: it is gone from the next status", async () => {
    const { status, clock, hub } = setup([thread("4", "completed", { pullRequests: PR(14) })]);

    expect((await status.read()).doneSinceLast).toHaveLength(1);
    clock.advance(60_000);

    expect((await status.read()).doneSinceLast).toHaveLength(0);
    hub.setThreads([
      thread("4", "completed", { pullRequests: PR(14) }),
      thread("6", "completed", { pullRequests: PR(16), updatedAt: "2026-12-12T12:01:30Z" }),
    ]);
    clock.advance(60_000);
    expect((await status.read()).doneSinceLast.map((entry) => entry.pullRequest.number)).toEqual([
      16,
    ]);
  });

  test("a finished thread older than a day is not news at the first status", async () => {
    const { status } = setup([
      thread("4", "completed", { pullRequests: PR(14), updatedAt: "2026-12-10T08:00:00Z" }),
    ]);

    expect((await status.read()).doneSinceLast).toEqual([]);
  });

  test("a thread without a readable pull request still shows, with the fixed text", async () => {
    const { status } = setup([
      thread("1", "running", {
        pullRequests: [{ repository: "not a repo", number: 1, state: "open" }],
      }),
    ]);

    const result = await status.read();

    expect(result.running).toHaveLength(1);
    expect(result.running[0]?.pullRequest).toBeUndefined();
    expect(() => statusAnswer(result)).not.toThrow();
  });

  test("the status renders as a Slack answer", async () => {
    const { status } = setup([
      thread("1", "waiting", { pullRequests: PR(11) }),
      thread("2", "running", { pullRequests: PR(12) }),
      thread("4", "completed", { pullRequests: PR(14) }),
    ]);

    const answer = statusAnswer(await status.read());

    expect(answer.text).toBe("Venter på dig: 1, Kører: 1, Færdigt siden sidst: 1");
  });

  test("an empty hub gives three empty groups", async () => {
    const { status } = setup();

    expect(await status.read()).toEqual({ needsYou: [], running: [], doneSinceLast: [] });
  });

  test("a row that is not a thread is left out, not thrown over", async () => {
    const { status, hub } = setup();
    const callTool = hub.callTool;
    hub.callTool = async (name, args, signal) =>
      name === "t3_thread_list"
        ? {
            content: [
              { type: "text", text: JSON.stringify({ threads: [7, null, { title: "x" }] }) },
            ],
          }
        : callTool(name, args, signal);

    expect(await status.read()).toEqual({ needsYou: [], running: [], doneSinceLast: [] });
  });
});

describe("only the listed read tools are called", () => {
  test("a status read lists and asks for open questions, and calls nothing else", async () => {
    const { status, hub } = setup([thread("1", "running"), thread("2", "waiting")]);

    await status.read();

    expect(new Set(hub.toolNames)).toEqual(new Set(["t3_thread_list", "t3_pending_request"]));
    for (const call of hub.calls.filter((call) => call.name === "t3_pending_request")) {
      expect(call.args.action).toBe("list");
    }
  });

  test("no message text is read, so none can reach the status", async () => {
    const { status, hub } = setup([thread("1", "running")]);

    const seen = JSON.stringify(await status.read());

    expect(hub.toolNames).not.toContain("t3_thread_read");
    expect(seen).not.toContain("private words");
  });

  test("a button value names no thread", async () => {
    const { status } = setup([thread("secret-thread-id", "waiting")]);

    const seen = JSON.stringify((await status.read()).needsYou);

    expect(seen).not.toContain("secret-thread-id");
  });
});

describe("a hub that does not answer", () => {
  test("the status read throws, and the observer is told the hub is silent", async () => {
    const { status, hub, seen } = setup([thread("1", "running")]);
    hub.goDown();

    await expect(status.read()).rejects.toBeInstanceOf(HubUnavailableError);
    expect(seen).toEqual([false]);
  });

  test("a hub that answers with an error is not silent", async () => {
    const { status, hub, seen } = setup([thread("1", "running")]);
    hub.failTools();

    await expect(status.read()).rejects.toBeInstanceOf(HubUnavailableError);
    expect(seen).toEqual([true]);
  });

  test("a failed read does not use up the finished threads", async () => {
    const { status, hub } = setup([thread("4", "completed", { pullRequests: PR(14) })]);
    hub.goDown();
    await expect(status.read()).rejects.toBeInstanceOf(HubUnavailableError);
    hub.up();

    expect((await status.read()).doneSinceLast).toHaveLength(1);
  });

  test("the error and the log line carry no address", async () => {
    const { status, hub, lines } = setup([thread("1", "running")]);
    hub.goDown();

    const error = await status.read().catch((caught: unknown) => caught);

    expect(JSON.stringify([String(error), lines])).not.toContain("hub.example.test");
  });
});

describe("what is logged", () => {
  test("one line with the counts, no title and no address", async () => {
    const { status, lines } = setup([
      thread("1", "waiting", { pullRequests: PR(11) }),
      thread("2", "running"),
    ]);

    await status.read();

    const line = lines
      .map((entry) => JSON.parse(entry))
      .find((entry) => entry.msg === "t3 status read");
    expect(line).toMatchObject({ needsYou: 1, running: 1, doneSinceLast: 0 });
    expect(lines.join("\n")).not.toMatch(/Issue #|hub\.example/);
  });
});
