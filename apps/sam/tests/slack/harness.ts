import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogger, type Logger } from "../../src/log.js";
import {
  createSlackAdapter,
  type SlackAdapter,
  type SlackApi,
  type SlackSettings,
  type Status,
  type StatusSource,
} from "../../src/slack/index.js";
import { openStore, type Store } from "../../src/store.js";
import { type FakeClock, fakeClock } from "../support/clock.js";
import { type FakeSlack, fakeSlack } from "../support/slack.js";

export const SETTINGS: SlackSettings = {
  slackChannelId: "C0123ABCD45",
  slackAppId: "A0123ABCD45",
  slackTeamId: "T0123ABCD45",
  approverUserId: "U0123ABCD45",
};

export const BOT_TOKEN = "xoxb-test-FAKE0bot0token0a1b2c";
export const APP_TOKEN = "xapp-test-FAKE0app0token0d3e4f";

/** A recorded Socket Mode envelope from tests/slack/payloads: Sam receives its payload. */
export interface Envelope {
  envelope_id: string;
  type: string;
  payload: unknown;
}

export function envelope(name: string): Envelope {
  return JSON.parse(readFileSync(join(import.meta.dirname, "payloads", `${name}.json`), "utf8"));
}

/** The text at the path in a payload, or "" when it is not text. */
export function textAt(value: unknown, ...path: string[]): string {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null) return "";
    current = Reflect.get(current, key);
  }
  return typeof current === "string" ? current : "";
}

/** A fresh copy of a recorded envelope with the field at `path` in its payload set to `value`. */
export function changed(name: string, path: readonly string[], value: string): Envelope {
  const copy = envelope(name);
  let parent = copy.payload;
  for (const key of path.slice(0, -1)) {
    if (typeof parent !== "object" || parent === null) throw new Error(`no ${key} in ${name}`);
    parent = Reflect.get(parent, key);
  }
  const last = path.at(-1);
  if (typeof parent !== "object" || parent === null || last === undefined) {
    throw new Error(`no ${path.join(".")} in ${name}`);
  }
  Reflect.set(parent, last, value);
  return copy;
}

export const EMPTY_STATUS: Status = { needsYou: [], running: [], doneSinceLast: [] };

export function fixedStatus(status: Status): StatusSource {
  return { read: async () => status };
}

export interface World {
  dir: string;
  dbPath: string;
  clock: FakeClock;
  store: Store;
  slack: FakeSlack;
  lines: string[];
  log: Logger;
  adapter: SlackAdapter;
  /** One entry per ack: whether the envelope's id was in processed_event when Sam acked. */
  acks: { storedBefore: boolean }[];
  deliver(envelope: Envelope): Promise<void>;
  /** Closes the store and opens a new Sam on the same file: a restart. */
  restart(): void;
  close(): void;
}

export function world(
  options: {
    status?: StatusSource;
    api?: (slack: FakeSlack) => SlackApi;
    secrets?: readonly string[];
    /** The store fails to record any envelope. */
    storeFails?: boolean;
  } = {},
): World {
  const dir = mkdtempSync(join(tmpdir(), "sam-slack-"));
  const dbPath = join(dir, "sam.sqlite");
  const clock = fakeClock(new Date("2026-12-12T09:00:00Z"));
  const lines: string[] = [];
  const log = createLogger({
    sink: (line) => lines.push(line),
    secrets: options.secrets ?? [BOT_TOKEN, APP_TOKEN],
    clock,
  });
  const slack = fakeSlack();
  const api: SlackApi = options.api ? options.api(slack) : slack;
  const status = options.status ?? fixedStatus(EMPTY_STATUS);

  const failing = {
    recordEvent: (): boolean => {
      throw new Error("disk I/O error");
    },
  };
  const build = (store: Store): SlackAdapter =>
    createSlackAdapter({
      settings: SETTINGS,
      store: options.storeFails ? failing : store,
      api,
      status,
      log,
    });

  const store = openStore(dbPath, clock);
  const self: World = {
    dir,
    dbPath,
    clock,
    store,
    slack,
    lines,
    log,
    adapter: build(store),
    acks: [],
    deliver: async (recorded) => {
      const eventIds = eventIdsOf(recorded);
      await self.adapter.handle(recorded.payload, async () => {
        self.acks.push({
          storedBefore: eventIds.some((id) => self.store.firstSeen(id) !== undefined),
        });
      });
    },
    restart: () => {
      self.store.close();
      self.store = openStore(dbPath, clock);
      self.adapter = build(self.store);
    },
    close: () => {
      self.store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return self;
}

/** The ids the adapter may record an envelope under, for the ack-order check only. */
function eventIdsOf(recorded: Envelope): string[] {
  const payload = recorded.payload;
  return [
    `slack-event:${textAt(payload, "event_id")}`,
    `slack-command:${textAt(payload, "trigger_id")}`,
    `slack-interaction:${textAt(payload, "trigger_id")}`,
  ];
}

/** Every string a test can see leave Sam: log lines, posts, updates and ephemeral replies. */
export function everythingWritten(w: World, ...errors: unknown[]): string {
  return [
    ...w.lines,
    JSON.stringify(w.slack.posted),
    JSON.stringify(w.slack.updated),
    JSON.stringify(w.slack.ephemeral),
    ...errors.map((error) =>
      error instanceof Error
        ? [error.message, error.stack ?? "", String(error.cause ?? "")].join("\n")
        : String(error),
    ),
  ].join("\n");
}
