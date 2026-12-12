import { afterEach, describe, expect, test } from "vitest";
import { createT3Client } from "../../src/t3-client/client.js";
import { createHttpTransport } from "../../src/t3-client/http-transport.js";
import type { Json } from "../../src/t3-client/transport.js";
import { FAKE_TOKEN, type HttpMcpServer, startHttpMcpServer } from "../support/mcp-http-server.js";

const THREADS: Json = { threads: [{ threadId: "thread-1", title: "Issue #61" }], total: 1 };

let server: HttpMcpServer | undefined;

async function setup() {
  server = await startHttpMcpServer({ tools: () => THREADS });
  const transport = createHttpTransport({ url: server.url, token: FAKE_TOKEN });
  const client = createT3Client({ transport, mode: "read", projectId: "p", timeoutMs: 2_000 });
  return { server, client };
}

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe("the HTTP transport against a fake MCP server", () => {
  test("opens a session, then calls the tool with the bearer token", async () => {
    const { server, client } = await setup();

    expect(await client.listThreads()).toEqual({ ok: true, value: THREADS });

    expect(server.methods).toEqual(["initialize", "notifications/initialized", "tools/call"]);
    expect(server.toolCalls).toEqual([{ name: "t3_thread_list", args: { projectId: "p" } }]);
    expect(new Set(server.authorizations)).toEqual(new Set([`Bearer ${FAKE_TOKEN}`]));
  });

  test("keeps the session for the next call", async () => {
    const { server, client } = await setup();

    await client.listThreads();
    await client.listThreads();

    expect(server.methods.filter((method) => method === "initialize")).toHaveLength(1);
    expect(server.toolCalls).toHaveLength(2);
  });

  test("reads an answer that comes as an event stream", async () => {
    const { server, client } = await setup();
    server.streamAnswers(true);

    expect(await client.listThreads()).toEqual({ ok: true, value: THREADS });
  });

  test("does not wait for an event stream the hub leaves open after the answer", async () => {
    const { server, client } = await setup();
    server.streamAnswers(true, { keepOpen: true });

    expect(await client.listThreads()).toEqual({ ok: true, value: THREADS });
    expect(await client.listThreads()).toEqual({ ok: true, value: THREADS });
  });

  test("opens a new session once when the hub has forgotten the old one", async () => {
    const { server, client } = await setup();
    await client.listThreads();
    server.forgetSessions();

    expect(await client.listThreads()).toEqual({ ok: true, value: THREADS });
    expect(server.methods.filter((method) => method === "initialize")).toHaveLength(2);
  });

  test("a wrong token is a failed result, not unreachable", async () => {
    const running = await startHttpMcpServer({ tools: () => THREADS });
    server = running;
    const client = createT3Client({
      transport: createHttpTransport({ url: running.url, token: "t3-test-WRONG" }),
      mode: "read",
      projectId: "p",
      timeoutMs: 2_000,
    });

    expect(await client.listThreads()).toEqual({ ok: false, failure: "failed" });
  });

  test("a stopped hub behind a gateway answering 503 is unreachable", async () => {
    const { server, client } = await setup();
    server.stopBehind(true);

    expect(await client.listThreads()).toEqual({ ok: false, failure: "unreachable" });
  });

  test("nothing listening is unreachable", async () => {
    const closed = await startHttpMcpServer({ tools: () => THREADS });
    const url = closed.url;
    await closed.close();
    const client = createT3Client({
      transport: createHttpTransport({ url, token: FAKE_TOKEN }),
      mode: "read",
      projectId: "p",
      timeoutMs: 2_000,
    });

    expect(await client.listThreads()).toEqual({ ok: false, failure: "unreachable" });
  });

  test("a redirect is not followed, so the token goes only where the address says", async () => {
    const { server, client } = await setup();
    const other = await startHttpMcpServer({ tools: () => THREADS });
    try {
      server.redirectTo(other.url);

      expect((await client.listThreads()).ok).toBe(false);
      expect(other.authorizations).toEqual([]);
    } finally {
      await other.close();
    }
  });

  test("a slow hub ends as a timeout through the client's abort signal", async () => {
    const hang = createHttpTransport({
      url: "http://127.0.0.1:1/mcp",
      token: FAKE_TOKEN,
      fetch: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    });
    const client = createT3Client({ transport: hang, mode: "read", projectId: "p", timeoutMs: 50 });

    expect(await client.listThreads()).toEqual({ ok: false, failure: "timeout" });
  });

  test("neither the address nor the token reaches a result or an error message", async () => {
    const { server, client } = await setup();
    server.stopBehind(true);

    const errors: string[] = [];
    for (const wrong of [FAKE_TOKEN, "t3-test-WRONG"]) {
      const t = createHttpTransport({ url: server.url, token: wrong });
      try {
        await t.callTool("t3_thread_list", {}, new AbortController().signal);
      } catch (error) {
        errors.push(String(error), error instanceof Error ? (error.stack ?? "") : "");
      }
    }
    const result = await client.listThreads();

    const seen = JSON.stringify([errors, result]);
    expect(errors.length).toBeGreaterThan(0);
    expect(seen).not.toContain(FAKE_TOKEN);
    expect(seen).not.toContain("t3-test-WRONG");
    expect(seen).not.toContain(server.url);
    expect(seen).not.toContain("127.0.0.1");
  });
});
