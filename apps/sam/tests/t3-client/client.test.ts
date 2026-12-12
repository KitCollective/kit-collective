import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { loadConfig } from "../../src/config.js";
import { createLogger } from "../../src/log.js";
import { createT3Client } from "../../src/t3-client/client.js";
import { t3ClientSchema } from "../../src/t3-client/config.js";
import { fakeClock } from "../support/clock.js";
import { fakeT3Mcp } from "../support/t3-mcp.js";

const PROJECT = "project-kc";
const TIMEOUT = 5_000;

function setup(options: { projectId?: string; mode?: "read" | "full" } = { projectId: PROJECT }) {
  const server = fakeT3Mcp();
  const lines: string[] = [];
  const logger = createLogger({
    sink: (line) => lines.push(line),
    secrets: [],
    clock: fakeClock(new Date("2026-12-12T09:00:00Z")),
  });
  const client = createT3Client({
    transport: server,
    mode: options.mode ?? "full",
    projectId: options.projectId,
    timeoutMs: TIMEOUT,
    logger,
  });
  return { server, client, lines };
}

describe("allowed calls", () => {
  test("lists threads in the project", async () => {
    const { client, server } = setup();

    const result = await client.listThreads({ limit: 5 });

    expect(result).toEqual({
      ok: true,
      value: [{ id: "thread-1", title: "Issue #019", projectId: "project-kc" }],
    });
    expect(server.calls).toEqual([
      { name: "t3_thread_list", args: { projectId: PROJECT, limit: 5 } },
    ]);
  });

  test("reads a thread", async () => {
    const { client } = setup();

    expect(await client.readThread("thread-1")).toEqual({
      ok: true,
      value: { id: "thread-1", title: "Issue #019", projectId: "project-kc" },
    });
  });

  test("launches a thread in the KitCollective project", async () => {
    const { client, server } = setup();

    const result = await client.launchThread({ title: "Issue #020", message: "Start ENG-20" });

    expect(result).toEqual({
      ok: true,
      value: { id: "thread-2", title: "Issue #020", projectId: PROJECT },
    });
    expect(server.calls).toEqual([
      {
        name: "t3_thread_launch",
        args: { projectId: PROJECT, title: "Issue #020", message: "Start ENG-20" },
      },
    ]);
  });

  test("sends a message to a thread", async () => {
    const { client, server } = setup();

    expect(await client.sendMessage("thread-1", "go on")).toEqual({
      ok: true,
      value: { delivered: true },
    });
    expect(server.calls).toEqual([
      { name: "t3_thread_send", args: { threadId: "thread-1", message: "go on" } },
    ]);
  });

  test("reads pending requests, listing only", async () => {
    const { client, server } = setup();

    expect(await client.readPendingRequests("thread-1")).toEqual({ ok: true, value: [] });
    expect(server.calls).toEqual([
      { name: "t3_pending_request", args: { action: "list", threadId: "thread-1" } },
    ]);
  });
});

describe("refused calls", () => {
  test.each([
    ["a tool off the list", "t3_thread_interrupt", { threadId: "thread-1" }],
    ["a tool that deletes", "t3_project_delete", { projectId: PROJECT }],
    [
      "an extra argument on an allowed tool",
      "t3_thread_send",
      { threadId: "thread-1", message: "hi", mode: "restart" },
    ],
    [
      "answering a pending request",
      "t3_pending_request",
      { action: "respond", requestId: "r1", answers: {} },
    ],
    ["a read without a thread id", "t3_thread_read", {}],
  ])("%s never reaches the server", async (_name, tool, args) => {
    const { client, server } = setup();

    expect(await client.call(tool, args)).toEqual({ ok: false, failure: "refused" });
    expect(server.calls).toEqual([]);
  });

  test("a launch through call is refused, so it cannot carry another project id", async () => {
    const { client, server } = setup();

    const result = await client.call("t3_thread_launch", {
      projectId: "other",
      title: "x",
      message: "y",
    });

    expect(result).toEqual({ ok: false, failure: "refused" });
    expect(server.calls).toEqual([]);
  });
});

describe("launch without a project id", () => {
  test.each([undefined, "", "   "])(
    "fails as a typed result for %j, sending nothing",
    async (projectId) => {
      const { client, server } = setup({ projectId });

      expect(await client.launchThread({ title: "t", message: "m" })).toEqual({
        ok: false,
        failure: "missing-project-id",
      });
      expect(server.calls).toEqual([]);
    },
  );

  test("reading still works without it", async () => {
    const { client } = setup({});

    expect((await client.readThread("thread-1")).ok).toBe(true);
  });

  test("the id comes from SAM_T3_PROJECT_ID, and a malformed one is a config error", () => {
    expect(loadConfig({ SAM_T3_PROJECT_ID: "project-kc" }, t3ClientSchema).t3ProjectId).toBe(
      "project-kc",
    );
    expect(loadConfig({}, t3ClientSchema).t3ProjectId).toBeUndefined();
    expect(() => loadConfig({ SAM_T3_PROJECT_ID: "two words" }, t3ClientSchema)).toThrow(
      "SAM_T3_PROJECT_ID",
    );
  });
});

describe("a machine that does not answer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a call that never answers times out as a result", async () => {
    const { client, server } = setup();
    server.hang();

    const pending = client.readThread("thread-1");
    await vi.advanceTimersByTimeAsync(TIMEOUT);

    expect(await pending).toEqual({ ok: false, failure: "timeout" });
  });

  test("a call that answers in time does not time out", async () => {
    const { client } = setup();

    const pending = client.listThreads();
    await vi.advanceTimersByTimeAsync(TIMEOUT * 2);

    expect((await pending).ok).toBe(true);
  });
});

describe("an unreachable machine", () => {
  test("is a typed result, not a throw", async () => {
    const { client, server } = setup();
    server.goDown();

    expect(await client.listThreads()).toEqual({ ok: false, failure: "unreachable" });
    expect(await client.launchThread({ title: "t", message: "m" })).toEqual({
      ok: false,
      failure: "unreachable",
    });
  });
});

describe("a failing server", () => {
  test("a failing tool is a failed result", async () => {
    const { client, server } = setup();
    server.failTools();

    expect(await client.sendMessage("thread-1", "hi")).toEqual({ ok: false, failure: "failed" });
  });

  test("an unexpected throw is a failed result", async () => {
    const { client, server } = setup();
    server.breakWith(new Error("socket hang up"));

    expect(await client.readThread("thread-1")).toEqual({ ok: false, failure: "failed" });
  });
});

describe("nothing secret is kept or logged", () => {
  test("no address, token or message text reaches a result or a log line", async () => {
    const { client, server, lines } = setup();
    const results = [];
    server.goDown();
    results.push(await client.listThreads());
    server.breakWith(new Error("401 for https://t3.example.test/mcp?token=secret-token"));
    results.push(await client.readThread("thread-1"));
    server.failTools();
    results.push(await client.sendMessage("thread-1", "private words"));
    results.push(await client.call("t3_project_delete", { projectId: "p" }));

    const seen = JSON.stringify([results, lines]);
    expect(seen).not.toMatch(/t3\.example|secret-token|private words|thread-1/);
    expect(lines).toHaveLength(4);
  });
});

describe("read mode", () => {
  test("a launch is refused before it is sent, also with a project id", async () => {
    const { client, server } = setup({ projectId: PROJECT, mode: "read" });

    expect(await client.launchThread({ title: "t", message: "m" })).toEqual({
      ok: false,
      failure: "read-only",
    });
    expect(server.calls).toEqual([]);
  });

  test("a send is refused before it is sent", async () => {
    const { client, server } = setup({ projectId: PROJECT, mode: "read" });

    expect(await client.sendMessage("thread-1", "hi")).toEqual({
      ok: false,
      failure: "read-only",
    });
    expect(server.calls).toEqual([]);
  });

  test("a launch or a send that arrives as data through call is refused too", async () => {
    const { client, server } = setup({ projectId: PROJECT, mode: "read" });

    expect(await client.call("t3_thread_send", { threadId: "thread-1", message: "hi" })).toEqual({
      ok: false,
      failure: "read-only",
    });
    expect(
      await client.call("t3_thread_launch", { projectId: PROJECT, title: "t", message: "m" }),
    ).toEqual({ ok: false, failure: "refused" });
    expect(server.calls).toEqual([]);
  });

  test("listing, reading and listing pending requests still pass", async () => {
    const { client, server } = setup({ projectId: PROJECT, mode: "read" });

    expect((await client.listThreads()).ok).toBe(true);
    expect((await client.readThread("thread-1")).ok).toBe(true);
    expect((await client.readPendingRequests()).ok).toBe(true);
    expect(server.calls.map((call) => call.name)).toEqual([
      "t3_thread_list",
      "t3_thread_read",
      "t3_pending_request",
    ]);
  });

  test("the refusal is logged by tool and outcome only", async () => {
    const { client, lines } = setup({ projectId: PROJECT, mode: "read" });

    await client.sendMessage("thread-1", "private words");

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      msg: "t3 call",
      tool: "t3_thread_send",
      outcome: "read-only",
    });
    expect(lines[0]).not.toMatch(/private words|thread-1/);
  });
});

describe("list filter by status", () => {
  test("passes known statuses to the server", async () => {
    const { client, server } = setup({ projectId: PROJECT, mode: "read" });

    await client.listThreads({ statuses: ["running", "waiting"] });

    expect(server.calls).toEqual([
      { name: "t3_thread_list", args: { projectId: PROJECT, statuses: ["running", "waiting"] } },
    ]);
  });

  test("refuses a status T3 does not know, and a filter that is not a list of statuses", async () => {
    const { client, server } = setup({ projectId: PROJECT, mode: "read" });

    expect(await client.call("t3_thread_list", { statuses: ["not-a-status"] })).toEqual({
      ok: false,
      failure: "refused",
    });
    expect(await client.call("t3_thread_list", { statuses: "running" })).toEqual({
      ok: false,
      failure: "refused",
    });
    expect(server.calls).toEqual([]);
  });
});
