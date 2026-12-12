import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { ConfigError, type Setting, samConfigSchema } from "../src/config.js";
import { type Sam, start } from "../src/start.js";
import { fakeClock } from "./support/clock.js";

const validEnv = {
  SAM_SLACK_CHANNEL_ID: "C0123ABCD45",
  SAM_SLACK_APP_ID: "A0123ABCD45",
  SAM_SLACK_TEAM_ID: "T0123ABCD45",
  SAM_APPROVER_USER_ID: "U0123ABCD45",
  SAM_SLACK_BOT_TOKEN: "xoxb-test-FAKE0bot0token0a1b2c",
  SAM_SLACK_APP_TOKEN: "xapp-test-FAKE0app0token0d3e4f",
  SAM_MACHINES: "harness:3,mac:1",
  SAM_WRITE_SCOPE_SOURCE: "ticket",
};

let dir: string;
let lines: string[];
let running: Sam | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sam-start-"));
  lines = [];
  running = undefined;
});

afterEach(() => {
  running?.close();
  rmSync(dir, { recursive: true, force: true });
});

function startWith(env: Record<string, string | undefined>, dbPath = join(dir, "sam.sqlite")) {
  running = start({
    env,
    dbPath,
    sink: (line) => lines.push(line),
    clock: fakeClock(new Date("2026-12-11T09:00:00Z")),
  });
  return running;
}

function thrownBy(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    if (error instanceof Error) return error;
    throw error;
  }
  throw new Error("expected a throw");
}

describe("start", () => {
  test("with valid settings returns the config and an open event store", () => {
    const sam = startWith(validEnv);

    expect(sam.config.machines).toEqual([
      { name: "harness", capacity: 3 },
      { name: "mac", capacity: 1 },
    ]);
    expect(sam.config.enabled).toBe(false);
    expect(sam.store.recordEvent({ id: "delivery-1", source: "github" })).toBe(true);
    expect(sam.store.recordEvent({ id: "delivery-1", source: "github" })).toBe(false);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      level: "info",
      msg: "sam started",
      enabled: false,
      schemaVersion: 2,
    });
  });

  test("with invalid settings fails with the clear message and never opens the store", () => {
    const dbPath = join(dir, "sam.sqlite");

    const error = thrownBy(() => startWith({ ...validEnv, SAM_MACHINES: "harness" }, dbPath));

    expect(error).toBeInstanceOf(ConfigError);
    expect(error.message).toContain("SAM_MACHINES: expected name:capacity pairs");
    expect(existsSync(dbPath)).toBe(false);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      level: "error",
      msg: "sam cannot start",
      error: { name: "ConfigError" },
    });
  });

  test("a store that cannot open fails start with the reason", () => {
    const error = thrownBy(() => startWith(validEnv, join(dir, "missing", "sam.sqlite")));

    expect(error.message).toContain("event store");
    expect(error.message).toContain("unable to open database file");
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      level: "error",
      msg: "sam cannot start",
    });
  });
});

describe("no value of a secret appears in logs or errors", () => {
  const SECRET = "xoxb-FAKE0SECRET0c41d9";
  // A schema with one more secret setting proves the path every secret setting takes; the Slack
  // tokens themselves are checked in tests/slack/secrets.test.ts.
  const token: Setting<string> = {
    env: "SAM_TEST_TOKEN",
    secret: true,
    parse: (raw) =>
      raw?.startsWith("xoxb-")
        ? { ok: true, value: raw }
        : { ok: false, rule: "expected a bot token" },
  };
  const schema = { ...samConfigSchema, token };

  function startWithSecret(env: Record<string, string | undefined>, dbPath: string) {
    running = start({
      env: { SAM_TEST_TOKEN: SECRET, ...env },
      dbPath,
      sink: (line) => lines.push(line),
      clock: fakeClock(new Date("2026-12-11T09:00:00Z")),
      schema,
    });
    return running;
  }

  function everythingWritten(error?: Error): string {
    return [...lines, error?.message ?? "", error?.stack ?? "", String(error?.cause ?? "")].join(
      "\n",
    );
  }

  test("not when the secret was pasted into other settings that fail", () => {
    const error = thrownBy(() =>
      startWithSecret(
        { ...validEnv, SAM_SLACK_CHANNEL_ID: SECRET, SAM_MACHINES: SECRET, SAM_ENABLED: SECRET },
        join(dir, "sam.sqlite"),
      ),
    );

    expect(error).toBeInstanceOf(ConfigError);
    expect(lines.length).toBeGreaterThan(0);
    expect(everythingWritten(error)).not.toContain(SECRET);
  });

  test("not when the secret setting itself fails its rule", () => {
    const badToken = "not-a-token-FAKE0SECRET0e72a1";

    const error = thrownBy(() =>
      startWithSecret({ ...validEnv, SAM_TEST_TOKEN: badToken }, join(dir, "sam.sqlite")),
    );

    expect(error.message).toContain("SAM_TEST_TOKEN: expected a bot token");
    expect(lines.length).toBeGreaterThan(0);
    expect(everythingWritten(error)).not.toContain(badToken);
  });

  test("not when the event store fails on a path that holds the secret", () => {
    const error = thrownBy(() => startWithSecret(validEnv, join(dir, SECRET, "sam.sqlite")));

    expect(error.message).toContain("unable to open database file");
    expect(lines.length).toBeGreaterThan(0);
    expect(everythingWritten(error)).not.toContain(SECRET);
  });

  test("not when start succeeds and logs", () => {
    const sam = startWithSecret(validEnv, join(dir, "sam.sqlite"));
    sam.log.info(`token is ${SECRET}`);

    expect(lines.length).toBe(2);
    expect(everythingWritten()).not.toContain(SECRET);
  });
});
