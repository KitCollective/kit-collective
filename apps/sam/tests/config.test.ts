import { describe, expect, test } from "vitest";
import { ConfigError, loadConfig, samConfigSchema, secretValues } from "../src/config.js";

const BOT_TOKEN = "xoxb-test-FAKE0bot0token0a1b2c";
const APP_TOKEN = "xapp-test-FAKE0app0token0d3e4f";

const validEnv = {
  SAM_SLACK_CHANNEL_ID: "C0123ABCD45",
  SAM_SLACK_APP_ID: "A0123ABCD45",
  SAM_SLACK_TEAM_ID: "T0123ABCD45",
  SAM_APPROVER_USER_ID: "U0123ABCD45",
  SAM_SLACK_BOT_TOKEN: BOT_TOKEN,
  SAM_SLACK_APP_TOKEN: APP_TOKEN,
  SAM_MACHINES: "harness:3,mac:1",
  SAM_WRITE_SCOPE_SOURCE: "ticket",
  SAM_ENABLED: "true",
};

function configErrorFrom(env: Record<string, string | undefined>): ConfigError {
  try {
    loadConfig(env, samConfigSchema);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error("expected loadConfig to throw a ConfigError");
}

function problemsOf(env: Record<string, string | undefined>): readonly string[] {
  return configErrorFrom(env).problems;
}

describe("loadConfig with valid settings", () => {
  test("returns the typed settings", () => {
    const config = loadConfig(validEnv, samConfigSchema);

    expect(config).toEqual({
      slackChannelId: "C0123ABCD45",
      slackAppId: "A0123ABCD45",
      slackTeamId: "T0123ABCD45",
      approverUserId: "U0123ABCD45",
      slackBotToken: BOT_TOKEN,
      slackAppToken: APP_TOKEN,
      machines: [
        { name: "harness", capacity: 3 },
        { name: "mac", capacity: 1 },
      ],
      writeScopeSource: "ticket",
      enabled: true,
      t3Mode: "read",
    });
  });

  test("returns a frozen config", () => {
    const config = loadConfig(validEnv, samConfigSchema);

    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.machines)).toBe(true);
    expect(Object.isFrozen(config.machines[0])).toBe(true);
  });

  test("the switch is off when SAM_ENABLED is not set", () => {
    const config = loadConfig({ ...validEnv, SAM_ENABLED: undefined }, samConfigSchema);

    expect(config.enabled).toBe(false);
  });

  test("the switch is off when SAM_ENABLED is false", () => {
    const config = loadConfig({ ...validEnv, SAM_ENABLED: "false" }, samConfigSchema);

    expect(config.enabled).toBe(false);
  });

  test("the write-scope source may be the pull request", () => {
    const config = loadConfig(
      { ...validEnv, SAM_WRITE_SCOPE_SOURCE: "pull-request" },
      samConfigSchema,
    );

    expect(config.writeScopeSource).toBe("pull-request");
  });
});

describe("loadConfig with invalid settings fails with a clear message", () => {
  test("a missing required setting names its env var", () => {
    expect(problemsOf({ ...validEnv, SAM_SLACK_CHANNEL_ID: undefined })).toEqual([
      "SAM_SLACK_CHANNEL_ID: required, not set",
    ]);
  });

  test("an empty required setting counts as not set", () => {
    expect(problemsOf({ ...validEnv, SAM_APPROVER_USER_ID: "" })).toEqual([
      "SAM_APPROVER_USER_ID: required, not set",
    ]);
  });

  test("a channel id that is not a Slack channel id is refused", () => {
    expect(problemsOf({ ...validEnv, SAM_SLACK_CHANNEL_ID: "general" })).toEqual([
      "SAM_SLACK_CHANNEL_ID: expected a Slack channel id (C or G followed by 8 or more capital letters or digits)",
    ]);
  });

  test("an app id that is not a Slack app id is refused", () => {
    expect(problemsOf({ ...validEnv, SAM_SLACK_APP_ID: "U0123ABCD45" })).toEqual([
      "SAM_SLACK_APP_ID: expected a Slack app id (A followed by 8 or more capital letters or digits)",
    ]);
  });

  test("a workspace id that is not a Slack workspace id is refused", () => {
    expect(problemsOf({ ...validEnv, SAM_SLACK_TEAM_ID: "workspace" })).toEqual([
      "SAM_SLACK_TEAM_ID: expected a Slack workspace id (T or E followed by 8 or more capital letters or digits)",
    ]);
  });

  test("an approver that is not a Slack user id is refused", () => {
    expect(problemsOf({ ...validEnv, SAM_APPROVER_USER_ID: "C0123ABCD45" })).toEqual([
      "SAM_APPROVER_USER_ID: expected a Slack user id (U or W followed by 8 or more capital letters or digits)",
    ]);
  });

  test.each([
    ["no capacity", "harness"],
    ["zero capacity", "harness:0"],
    ["negative capacity", "harness:-1"],
    ["fractional capacity", "harness:1.5"],
    ["an empty entry", "harness:1,,mac:1"],
    ["a name with spaces", "my mac:1"],
  ])("a machine list with %s is refused", (_case, machines) => {
    expect(problemsOf({ ...validEnv, SAM_MACHINES: machines })).toEqual([
      "SAM_MACHINES: expected name:capacity pairs separated by commas, each name lower case letters, digits or dashes and each capacity a positive whole number",
    ]);
  });

  test("a machine named twice is refused", () => {
    expect(problemsOf({ ...validEnv, SAM_MACHINES: "harness:1,harness:2" })).toEqual([
      "SAM_MACHINES: expected each machine name once",
    ]);
  });

  test("an unknown write-scope source is refused", () => {
    expect(problemsOf({ ...validEnv, SAM_WRITE_SCOPE_SOURCE: "linear" })).toEqual([
      "SAM_WRITE_SCOPE_SOURCE: expected one of ticket, pull-request",
    ]);
  });

  test.each(["yes", "1", "TRUE", "on"])("a switch value of %s is refused", (value) => {
    expect(problemsOf({ ...validEnv, SAM_ENABLED: value })).toEqual([
      "SAM_ENABLED: expected true or false",
    ]);
  });

  test("every problem is reported at once, in schema order", () => {
    const error = configErrorFrom({ SAM_MACHINES: "harness:0", SAM_ENABLED: "maybe" });

    expect(error.problems).toEqual([
      "SAM_SLACK_CHANNEL_ID: required, not set",
      "SAM_SLACK_APP_ID: required, not set",
      "SAM_SLACK_TEAM_ID: required, not set",
      "SAM_APPROVER_USER_ID: required, not set",
      "SAM_SLACK_BOT_TOKEN: required, not set",
      "SAM_SLACK_APP_TOKEN: required, not set",
      "SAM_MACHINES: expected name:capacity pairs separated by commas, each name lower case letters, digits or dashes and each capacity a positive whole number",
      "SAM_WRITE_SCOPE_SOURCE: required, not set",
      "SAM_ENABLED: expected true or false",
    ]);
    expect(error.message).toBe(
      [
        "Sam cannot start: 9 settings are invalid.",
        "- SAM_SLACK_CHANNEL_ID: required, not set",
        "- SAM_SLACK_APP_ID: required, not set",
        "- SAM_SLACK_TEAM_ID: required, not set",
        "- SAM_APPROVER_USER_ID: required, not set",
        "- SAM_SLACK_BOT_TOKEN: required, not set",
        "- SAM_SLACK_APP_TOKEN: required, not set",
        "- SAM_MACHINES: expected name:capacity pairs separated by commas, each name lower case letters, digits or dashes and each capacity a positive whole number",
        "- SAM_WRITE_SCOPE_SOURCE: required, not set",
        "- SAM_ENABLED: expected true or false",
      ].join("\n"),
    );
  });

  test("the message never repeats the value it refused", () => {
    const value = "not-a-channel-7f3a9";

    const error = configErrorFrom({ ...validEnv, SAM_SLACK_CHANNEL_ID: value });

    expect(error.problems).toEqual([expect.stringMatching(/^SAM_SLACK_CHANNEL_ID: /)]);
    expect(error.message).not.toContain(value);
    expect(error.stack).not.toContain(value);
  });
});

describe("the T3 settings", () => {
  const T3_URL = "https://hub.example.test:3773/mcp";
  const T3_TOKEN = "t3-test-FAKE0bearer0token0z9y8x7";

  test("are optional: Sam starts without a T3 connection, in read mode", () => {
    const config = loadConfig(validEnv, samConfigSchema);

    expect(config.t3McpUrl).toBeUndefined();
    expect(config.t3Token).toBeUndefined();
    expect(config.t3TokenEndsAt).toBeUndefined();
    expect(config.t3Mode).toBe("read");
  });

  test("are read when set", () => {
    const config = loadConfig(
      {
        ...validEnv,
        SAM_T3_MCP_URL: T3_URL,
        SAM_T3_TOKEN: T3_TOKEN,
        SAM_T3_MODE: "read",
        SAM_T3_TOKEN_ENDS_AT: "2027-01-11T09:00:00Z",
      },
      samConfigSchema,
    );

    expect(config.t3McpUrl).toBe(T3_URL);
    expect(config.t3Token).toBe(T3_TOKEN);
    expect(config.t3TokenEndsAt).toEqual(new Date("2027-01-11T09:00:00Z"));
  });

  test("the address and the token are secrets, so the logger redacts both", () => {
    expect(samConfigSchema.t3McpUrl.secret).toBe(true);
    expect(samConfigSchema.t3Token.secret).toBe(true);
    expect(samConfigSchema.t3Mode.secret).toBe(false);
    expect(
      secretValues(
        { ...validEnv, SAM_T3_MCP_URL: T3_URL, SAM_T3_TOKEN: T3_TOKEN },
        samConfigSchema,
      ),
    ).toEqual(expect.arrayContaining([T3_URL, T3_TOKEN]));
  });

  test.each([
    ["SAM_T3_MCP_URL", "hub.example.test"],
    ["SAM_T3_MCP_URL", "ftp://hub.example.test/mcp"],
    ["SAM_T3_MCP_URL", "https://user:pass@hub.example.test/mcp"],
    ["SAM_T3_TOKEN", "two words"],
    ["SAM_T3_MODE", "full"],
    ["SAM_T3_TOKEN_ENDS_AT", "next month"],
    ["SAM_T3_TOKEN_ENDS_AT", "11-02-2027"],
  ])("%s=%j is refused by name, without repeating the value", (name, value) => {
    const error = configErrorFrom({ ...validEnv, [name]: value });

    expect(error.problems).toEqual([expect.stringMatching(new RegExp(`^${name}: expected `))]);
    expect(`${error.message}\n${error.stack}`).not.toContain(value);
  });
});

describe("the Slack tokens", () => {
  test("are secret settings, so the logger redacts both", () => {
    expect(samConfigSchema.slackBotToken.secret).toBe(true);
    expect(samConfigSchema.slackAppToken.secret).toBe(true);
    expect(secretValues(validEnv, samConfigSchema)).toEqual(
      expect.arrayContaining([BOT_TOKEN, APP_TOKEN]),
    );
  });

  test.each(["SAM_SLACK_BOT_TOKEN", "SAM_SLACK_APP_TOKEN"])("%s missing fails by name", (name) => {
    expect(problemsOf({ ...validEnv, [name]: undefined })).toEqual([`${name}: required, not set`]);
  });

  test("the two tokens swapped are refused by name, and neither value is repeated", () => {
    const error = configErrorFrom({
      ...validEnv,
      SAM_SLACK_BOT_TOKEN: APP_TOKEN,
      SAM_SLACK_APP_TOKEN: BOT_TOKEN,
    });

    expect(error.problems).toEqual([
      "SAM_SLACK_BOT_TOKEN: expected a Slack bot token (xoxb- followed by letters, digits or dashes)",
      "SAM_SLACK_APP_TOKEN: expected a Slack app-level token (xapp- followed by letters, digits or dashes)",
    ]);
    expect(`${error.message}\n${error.stack}`).not.toContain(BOT_TOKEN);
    expect(`${error.message}\n${error.stack}`).not.toContain(APP_TOKEN);
  });
});
