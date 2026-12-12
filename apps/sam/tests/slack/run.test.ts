import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { type SlackConnection, startSlack } from "../../src/slack/index.js";
import { type Sam, start } from "../../src/start.js";
import { fakeClock } from "../support/clock.js";
import { fakeSlack } from "../support/slack.js";
import { APP_TOKEN, BOT_TOKEN, EMPTY_STATUS, envelope, fixedStatus } from "./harness.js";

const env = {
  SAM_SLACK_CHANNEL_ID: "C0123ABCD45",
  SAM_SLACK_APP_ID: "A0123ABCD45",
  SAM_SLACK_TEAM_ID: "T0123ABCD45",
  SAM_APPROVER_USER_ID: "U0123ABCD45",
  SAM_SLACK_BOT_TOKEN: BOT_TOKEN,
  SAM_SLACK_APP_TOKEN: APP_TOKEN,
  SAM_MACHINES: "harness:3",
  SAM_WRITE_SCOPE_SOURCE: "ticket",
};

let dir: string;
let lines: string[];
let sam: Sam | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sam-run-"));
  lines = [];
});

afterEach(() => {
  sam?.close();
  sam = undefined;
  rmSync(dir, { recursive: true, force: true });
});

function startSam(overrides: Record<string, string | undefined> = {}): Sam {
  sam = start({
    env: { ...env, ...overrides },
    dbPath: join(dir, "sam.sqlite"),
    sink: (line) => lines.push(line),
    clock: fakeClock(new Date("2026-12-12T09:00:00Z")),
  });
  return sam;
}

async function errorFrom(run: () => Promise<unknown>): Promise<Error> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Error) return error;
    throw error;
  }
  throw new Error("expected a throw");
}

function fakeConnection(startError?: Error) {
  const slack = fakeSlack();
  const seen: {
    tokens?: { botToken: string; appToken: string };
    handle?: SlackConnection["start"] extends (h: infer H) => unknown ? H : never;
  } = {};
  const connect = (tokens: { botToken: string; appToken: string }): SlackConnection => {
    seen.tokens = tokens;
    return {
      api: slack,
      start: async (handle) => {
        if (startError) throw startError;
        seen.handle = handle;
      },
      stop: async () => {},
    };
  };
  return { slack, seen, connect };
}

describe("Sam starts its Slack connection from the settings", () => {
  test("connects with the two tokens and answers a /sam that arrives on the connection", async () => {
    const started = startSam();
    const { slack, seen, connect } = fakeConnection();

    await startSlack(started, { status: fixedStatus(EMPTY_STATUS), connect });
    await seen.handle?.(envelope("slash-command-sam").payload, async () => {});

    expect(seen.tokens).toEqual({ botToken: BOT_TOKEN, appToken: APP_TOKEN });
    expect(slack.posted).toHaveLength(1);
    expect(lines.some((line) => line.includes("slack connected"))).toBe(true);
  });

  test("a connection that fails stops start with a reason that holds no token", async () => {
    const started = startSam();
    const { connect } = fakeConnection(new Error(`invalid_auth: ${APP_TOKEN} ${BOT_TOKEN}`));

    const error = await errorFrom(() =>
      startSlack(started, { status: fixedStatus(EMPTY_STATUS), connect }),
    );

    const written = [...lines, error.message, error.stack ?? ""].join("\n");
    expect(written).toContain("invalid_auth");
    expect(written).not.toContain(BOT_TOKEN);
    expect(written).not.toContain(APP_TOKEN);
  });

  test("tokens pasted into the wrong settings stop start by name, and neither value is written", async () => {
    const error = await errorFrom(async () =>
      startSam({
        SAM_SLACK_BOT_TOKEN: APP_TOKEN,
        SAM_SLACK_APP_TOKEN: BOT_TOKEN,
        SAM_SLACK_CHANNEL_ID: BOT_TOKEN,
      }),
    );

    expect(error.message).toContain("SAM_SLACK_BOT_TOKEN");
    expect(error.message).toContain("SAM_SLACK_APP_TOKEN");
    const written = [...lines, error.message, error.stack ?? ""].join("\n");
    expect(written).not.toContain(BOT_TOKEN);
    expect(written).not.toContain(APP_TOKEN);
  });
});
