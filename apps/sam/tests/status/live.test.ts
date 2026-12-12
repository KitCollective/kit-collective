import { afterEach, describe, expect, test } from "vitest";
import { ConfigError } from "../../src/config.js";
import { createSlackAdapter } from "../../src/slack/index.js";
import { createLiveT3, type LiveSettings } from "../../src/status/live.js";
import type { Json } from "../../src/t3-client/transport.js";
import { envelope, SETTINGS, type World, world } from "../slack/harness.js";
import { FAKE_TOKEN, type HttpMcpServer, startHttpMcpServer } from "../support/mcp-http-server.js";

const MINUTE = 60_000;

const THREADS = [
  {
    threadId: "mcp:1",
    title: "Issue #61 private ticket words",
    status: "running",
    updatedAt: "2026-12-12T08:00:00Z",
    pullRequests: [{ repository: "kitcollective/kit-collective", number: 61, state: "open" }],
  },
];

function isObject(value: Json): value is { readonly [key: string]: Json } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tools(name: string, args: Json): Json {
  if (name === "t3_thread_list") {
    const statuses = isObject(args) ? args.statuses : undefined;
    return {
      threads: THREADS.filter(
        (thread) => !Array.isArray(statuses) || statuses.includes(thread.status),
      ),
    };
  }
  return { requestIds: [] };
}

let server: HttpMcpServer | undefined;
let w: World | undefined;

afterEach(async () => {
  await server?.close();
  w?.close();
  server = undefined;
  w = undefined;
});

function settings(url: string): LiveSettings {
  return {
    t3McpUrl: url,
    t3Token: FAKE_TOKEN,
    t3Mode: "read",
    t3ProjectId: "project-kc",
    t3TokenEndsAt: undefined,
  };
}

describe("createLiveT3", () => {
  test("neither address nor token: no live side", () => {
    w = world();

    expect(
      createLiveT3({
        config: { ...settings("x"), t3McpUrl: undefined, t3Token: undefined },
        clock: w.clock,
        log: w.log,
        store: w.store,
      }),
    ).toBeUndefined();
  });

  test.each([
    [
      "the token is missing",
      { t3Token: undefined },
      "SAM_T3_TOKEN: required when SAM_T3_MCP_URL is set",
    ],
    [
      "the address is missing",
      { t3McpUrl: undefined },
      "SAM_T3_MCP_URL: required when SAM_T3_TOKEN is set",
    ],
  ])(
    "half a connection refuses to start when %s, naming the variable",
    (_name, change, problem) => {
      const sam = world();
      w = sam;
      const make = () =>
        createLiveT3({
          config: { ...settings("http://127.0.0.1:1/mcp"), ...change },
          clock: sam.clock,
          log: sam.log,
          store: sam.store,
        });

      expect(make).toThrow(ConfigError);
      expect(make).toThrow(problem);
    },
  );
});

describe("Sam against a fake hub over HTTP, through the Slack adapter", () => {
  test("/sam answers with the live groups, and the log has the counts, no address", async () => {
    server = await startHttpMcpServer({ tools });
    w = world({ secrets: [server.url, FAKE_TOKEN] });
    const live = createLiveT3({
      config: settings(server.url),
      clock: w.clock,
      log: w.log,
      store: w.store,
    });
    if (live === undefined) throw new Error("expected a live side");
    const adapter = createSlackAdapter({
      settings: SETTINGS,
      store: w.store,
      api: w.slack,
      status: live.status,
      log: w.log,
    });

    await adapter.handle(envelope("slash-command-sam").payload, async () => {});

    expect(w.slack.posted).toHaveLength(1);
    expect(w.slack.posted[0]?.text).toBe("Venter på dig: 0, Kører: 1, Færdigt siden sidst: 0");
    expect(JSON.stringify(w.slack.posted)).toContain("#61");
    // The only tools the hub saw are the read tools.
    expect(new Set(server.toolCalls.map((call) => call.name))).toEqual(
      new Set(["t3_thread_list", "t3_pending_request"]),
    );
    const written = w.lines.join("\n");
    expect(written).toContain('"msg":"t3 status read"');
    expect(written).not.toContain(server.url);
    expect(written).not.toContain(FAKE_TOKEN);
    expect(written).not.toContain("127.0.0.1");
  });

  test("a stopped hub for ten minutes gives one Problem card, cleared when it answers again", async () => {
    server = await startHttpMcpServer({ tools });
    w = world({ secrets: [server.url, FAKE_TOKEN] });
    const live = createLiveT3({
      config: settings(server.url),
      clock: w.clock,
      log: w.log,
      store: w.store,
    });
    if (live === undefined) throw new Error("expected a live side");
    const { watch } = live;
    // The card channel is the real adapter on the fake Slack.
    const running = watch.start(w.adapter);
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Down from here: the proxy in front of the hub answers 503.
    server.stopBehind(true);
    for (let minute = 0; minute <= 12; minute++) {
      await watch.tick();
      w.clock.advance(MINUTE);
    }
    expect(w.slack.posted).toHaveLength(1);
    expect(w.slack.posted[0]?.text).toBe("Problem: Macen svarer ikke.");

    server.stopBehind(false);
    await watch.tick();
    expect(w.slack.posted).toHaveLength(1);
    expect(w.slack.updated).toHaveLength(1);
    expect(w.slack.updated[0]?.text).toBe("Problem: Macen svarer igen.");
    running.stop();

    const everything = JSON.stringify([w.lines, w.slack.posted, w.slack.updated]);
    expect(everything).not.toContain(server.url);
    expect(everything).not.toContain(FAKE_TOKEN);
    expect(everything).not.toContain("127.0.0.1");
  });

  test("a status read while the hub is silent posts nothing and leaks nothing", async () => {
    server = await startHttpMcpServer({ tools });
    w = world({ secrets: [server.url, FAKE_TOKEN] });
    const live = createLiveT3({
      config: settings(server.url),
      clock: w.clock,
      log: w.log,
      store: w.store,
    });
    if (live === undefined) throw new Error("expected a live side");
    const url = server.url;
    await server.close();
    server = undefined;

    await expect(live.status.read()).rejects.toThrow("did not answer");

    const everything = JSON.stringify(w.lines);
    expect(everything).not.toContain(url);
    expect(everything).not.toContain(FAKE_TOKEN);
    expect(everything).not.toContain("127.0.0.1");
  });
});
