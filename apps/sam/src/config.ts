/**
 * Sam's settings. The schema names, per setting, the environment variable it is read from and the
 * rule it must meet; loadConfig reads an injected env record and either returns a frozen, typed
 * config or throws one ConfigError listing every problem. A message names the variable and the rule,
 * never the value it refused: any value may be a secret.
 */

import { t3ClientSchema } from "./t3-client/config.js";

export type Parsed<T> = { ok: true; value: T } | { ok: false; rule: string };

export interface Setting<T> {
  /** The environment variable the value is read from. */
  readonly env: string;
  /** A secret value is redacted from every log line (see secretValues). */
  readonly secret: boolean;
  /** Receives the raw value, undefined when the variable is unset or empty. */
  parse(raw: string | undefined): Parsed<T>;
}

export type Schema = Record<string, Setting<unknown>>;

export type Config<S extends Schema> = {
  readonly [K in keyof S]: S[K] extends Setting<infer T> ? T : never;
};

export interface Machine {
  readonly name: string;
  readonly capacity: number;
}

const WRITE_SCOPE_SOURCES = ["ticket", "pull-request"] as const;
export type WriteScopeSource = (typeof WRITE_SCOPE_SOURCES)[number];

const NOT_SET = "required, not set";

function required<T>(env: string, parse: (raw: string) => Parsed<T>): Setting<T> {
  return {
    env,
    secret: false,
    parse: (raw) => (raw === undefined ? { ok: false, rule: NOT_SET } : parse(raw)),
  };
}

function matching(env: string, pattern: RegExp, rule: string): Setting<string> {
  return required(env, (raw) =>
    pattern.test(raw) ? { ok: true, value: raw } : { ok: false, rule },
  );
}

/** A secret: its value is redacted from every log line and never repeated in an error. */
function secretMatching(env: string, pattern: RegExp, rule: string): Setting<string> {
  return { ...matching(env, pattern, rule), secret: true };
}

const MACHINE_ENTRY = /^([a-z0-9][a-z0-9-]*):([1-9][0-9]*)$/;

function parseMachines(raw: string): Parsed<readonly Machine[]> {
  const machines: Machine[] = [];
  for (const entry of raw.split(",")) {
    const match = MACHINE_ENTRY.exec(entry.trim());
    if (!match) {
      return {
        ok: false,
        rule: "expected name:capacity pairs separated by commas, each name lower case letters, digits or dashes and each capacity a positive whole number",
      };
    }
    const [, name = "", capacity = ""] = match;
    machines.push(Object.freeze({ name, capacity: Number(capacity) }));
  }
  if (new Set(machines.map((machine) => machine.name)).size !== machines.length) {
    return { ok: false, rule: "expected each machine name once" };
  }
  return { ok: true, value: Object.freeze(machines) };
}

function parseWriteScopeSource(raw: string): Parsed<WriteScopeSource> {
  const source = WRITE_SCOPE_SOURCES.find((candidate) => candidate === raw);
  return source
    ? { ok: true, value: source }
    : { ok: false, rule: `expected one of ${WRITE_SCOPE_SOURCES.join(", ")}` };
}

/** The switch: unset is off, the safe default. Only the exact words true and false count. */
const enabledSwitch: Setting<boolean> = {
  env: "SAM_ENABLED",
  secret: false,
  parse: (raw) => {
    if (raw === undefined || raw === "false") return { ok: true, value: false };
    if (raw === "true") return { ok: true, value: true };
    return { ok: false, rule: "expected true or false" };
  },
};

/** Unset is fine: Sam then runs without a T3 connection. A set value must meet the rule. */
function optional<T>(
  env: string,
  secret: boolean,
  parse: (raw: string) => Parsed<T>,
): Setting<T | undefined> {
  return {
    env,
    secret,
    parse: (raw) => (raw === undefined ? { ok: true, value: undefined } : parse(raw)),
  };
}

/**
 * The T3 hub's MCP address. A secret, so it is redacted like a token. It must be an http or https
 * address without a name and password in it, because those would travel in every error.
 */
const t3McpUrl = optional("SAM_T3_MCP_URL", true, (raw): Parsed<string> => {
  const url = URL.parse(raw);
  const usable =
    url !== null &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.username === "" &&
    url.password === "";
  return usable
    ? { ok: true, value: raw }
    : { ok: false, rule: "expected an http or https address without a user name or password" };
});

const t3Token = optional(
  "SAM_T3_TOKEN",
  true,
  (raw): Parsed<string> =>
    /^\S+$/.test(raw)
      ? { ok: true, value: raw }
      : { ok: false, rule: "expected a token without spaces" },
);

/** Read only is the one mode there is; a wider one is a later ticket and a full-access token. */
const t3Mode: Setting<"read"> = {
  env: "SAM_T3_MODE",
  secret: false,
  parse: (raw) =>
    raw === undefined || raw === "read"
      ? { ok: true, value: "read" }
      : { ok: false, rule: "expected read" },
};

/** When the T3 sign-in ends, as the date the sign-in was issued with. Not a secret. */
const t3TokenEndsAt = optional("SAM_T3_TOKEN_ENDS_AT", false, (raw): Parsed<Date> => {
  const date = new Date(raw);
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(raw) &&
    !Number.isNaN(date.getTime())
    ? { ok: true, value: date }
    : { ok: false, rule: "expected a date and time such as 2027-01-11T09:00:00Z" };
});

export const samConfigSchema = {
  slackChannelId: matching(
    "SAM_SLACK_CHANNEL_ID",
    /^[CG][A-Z0-9]{8,}$/,
    "expected a Slack channel id (C or G followed by 8 or more capital letters or digits)",
  ),
  slackAppId: matching(
    "SAM_SLACK_APP_ID",
    /^A[A-Z0-9]{8,}$/,
    "expected a Slack app id (A followed by 8 or more capital letters or digits)",
  ),
  slackTeamId: matching(
    "SAM_SLACK_TEAM_ID",
    /^[TE][A-Z0-9]{8,}$/,
    "expected a Slack workspace id (T or E followed by 8 or more capital letters or digits)",
  ),
  approverUserId: matching(
    "SAM_APPROVER_USER_ID",
    /^[UW][A-Z0-9]{8,}$/,
    "expected a Slack user id (U or W followed by 8 or more capital letters or digits)",
  ),
  slackBotToken: secretMatching(
    "SAM_SLACK_BOT_TOKEN",
    /^xoxb-[A-Za-z0-9-]+$/,
    "expected a Slack bot token (xoxb- followed by letters, digits or dashes)",
  ),
  slackAppToken: secretMatching(
    "SAM_SLACK_APP_TOKEN",
    /^xapp-[A-Za-z0-9-]+$/,
    "expected a Slack app-level token (xapp- followed by letters, digits or dashes)",
  ),
  machines: required("SAM_MACHINES", parseMachines),
  writeScopeSource: required("SAM_WRITE_SCOPE_SOURCE", parseWriteScopeSource),
  enabled: enabledSwitch,
  ...t3ClientSchema,
  t3McpUrl,
  t3Token,
  t3Mode,
  t3TokenEndsAt,
} satisfies Schema;

export type SamConfig = Config<typeof samConfigSchema>;

export class ConfigError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      [
        `Sam cannot start: ${problems.length} ${problems.length === 1 ? "setting is" : "settings are"} invalid.`,
        ...problems.map((problem) => `- ${problem}`),
      ].join("\n"),
    );
    this.name = "ConfigError";
    this.problems = problems;
  }
}

type Env = Readonly<Record<string, string | undefined>>;

function rawValue(env: Env, name: string): string | undefined {
  const value = env[name];
  return value === undefined || value === "" ? undefined : value;
}

export function loadConfig<S extends Schema>(env: Env, schema: S): Config<S> {
  const config: Record<string, unknown> = {};
  const problems: string[] = [];
  for (const [key, setting] of Object.entries(schema)) {
    const parsed = setting.parse(rawValue(env, setting.env));
    if (parsed.ok) config[key] = parsed.value;
    else problems.push(`${setting.env}: ${parsed.rule}`);
  }
  if (problems.length > 0) throw new ConfigError(problems);
  // SAFETY: with no problem, every key of the schema holds the value its own setting parsed.
  return Object.freeze(config) as Config<S>;
}

/** The values of the schema's secret settings that are set in env, for the logger to redact. */
export function secretValues(env: Env, schema: Schema): string[] {
  return Object.values(schema)
    .filter((setting) => setting.secret)
    .map((setting) => rawValue(env, setting.env))
    .filter((value): value is string => value !== undefined);
}
