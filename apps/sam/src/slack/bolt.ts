/**
 * Sam's Slack connection: Bolt for JavaScript in Socket Mode. Bolt's SocketModeReceiver holds the
 * connection the app-level token opens, and Bolt's WebClient makes the calls with the bot token.
 *
 * Sam does not use Bolt's App: App acknowledges an Events API envelope before any middleware or
 * listener runs (@slack/bolt App.processEvent), and Sam must store every envelope before it is
 * acknowledged. So the receiver's Socket Mode client hands each envelope straight to Sam's handler,
 * which stores, then acks, then acts.
 */
import { type Logger as BoltLogger, LogLevel, SocketModeReceiver, webApi } from "@slack/bolt";
import type { Block } from "../cards/index.js";
import type { Logger } from "../log.js";
import type { SlackApi } from "./api.js";

export interface SlackConnection {
  api: SlackApi;
  start(handle: (body: unknown, ack: () => Promise<void>) => Promise<void>): Promise<void>;
  stop(): Promise<void>;
}

/** The three chat methods of Bolt's WebClient that Sam calls, with the arguments Sam passes. */
export interface ChatClient {
  chat: {
    postMessage(args: {
      channel: string;
      text: string;
      blocks?: Block[];
      thread_ts?: string;
    }): Promise<{ ts?: string }>;
    update(args: { channel: string; ts: string; text: string; blocks?: Block[] }): Promise<unknown>;
    postEphemeral(args: { channel: string; user: string; text: string }): Promise<unknown>;
  };
}

/** The SlackApi over Bolt's WebClient. */
export function slackApiFrom(client: ChatClient): SlackApi {
  return {
    postMessage: async ({ channel, text, blocks, threadTs }) => {
      const reply = await client.chat.postMessage({
        channel,
        text,
        ...(blocks === undefined ? {} : { blocks: [...blocks] }),
        ...(threadTs === undefined ? {} : { thread_ts: threadTs }),
      });
      if (reply.ts === undefined) throw new Error("chat.postMessage returned no ts");
      return { ts: reply.ts };
    },
    updateMessage: async ({ channel, ts, text, blocks }) => {
      await client.chat.update({
        channel,
        ts,
        text,
        ...(blocks === undefined ? {} : { blocks: [...blocks] }),
      });
    },
    postEphemeral: async (message) => {
      await client.chat.postEphemeral(message);
    },
  };
}

/** Bolt's and the WebClient's log lines go through Sam's logger, so a secret in one is redacted. */
function boltLogger(log: Logger): BoltLogger {
  let level = LogLevel.WARN;
  return {
    debug: () => {},
    info: () => {},
    warn: (...message) => log.info("slack warning", { detail: message.map(String).join(" ") }),
    error: (...message) =>
      log.error("slack error", undefined, { detail: message.map(String).join(" ") }),
    setLevel: (next) => {
      level = next;
    },
    getLevel: () => level,
    setName: () => {},
  };
}

export function boltConnection(options: {
  botToken: string;
  appToken: string;
  log: Logger;
  /** Tests pass a receiver that does not connect. */
  receiver?: SocketModeReceiver;
}): SlackConnection {
  const logger = boltLogger(options.log);
  const receiver =
    options.receiver ??
    new SocketModeReceiver({ appToken: options.appToken, logger, logLevel: LogLevel.WARN });
  const client = new webApi.WebClient(options.botToken, { logger, logLevel: LogLevel.WARN });
  return {
    api: slackApiFrom(client),
    start: async (handle) => {
      // Each envelope goes from Bolt's Socket Mode client straight to Sam's handler; the receiver
      // is given no App, so Bolt's App never acks an envelope Sam has not stored.
      receiver.client.on(
        "slack_event",
        ({ body, ack }: { body: unknown; ack: () => Promise<void> }) => handle(body, () => ack()),
      );
      await receiver.start();
    },
    stop: async () => {
      await receiver.stop();
    },
  };
}
