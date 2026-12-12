import { type ApprovalEvent, MERGE_ACTION_ID } from "../approval/index.js";
import type { Card } from "../cards/index.js";
import type { SamConfig } from "../config.js";
import type { Logger } from "../log.js";
import type { Store } from "../store.js";
import type { SlackApi, SlackMessage } from "./api.js";
import { type Incoming, type Origin, parseEnvelope } from "./envelope.js";
import { type StatusSource, statusAnswer } from "./status.js";
import { NOT_ACTIVE } from "./texts.js";

export type { Status, StatusSource } from "./status.js";

export type ActionHandler = (event: ApprovalEvent) => Promise<void>;

export type SlackSettings = Pick<
  SamConfig,
  "slackChannelId" | "slackAppId" | "slackTeamId" | "approverUserId"
>;

export interface SlackAdapter {
  handle(body: unknown, ack: () => Promise<void>): Promise<void>;
  registerAction(actionId: string, handler: ActionHandler): void;
  postCard(card: Card): Promise<string>;
  updateCard(ts: string, card: Card): Promise<void>;
  postInThread(ts: string, card: Card): Promise<string>;
}

const STATUS_COMMAND = "/sam";
const STATUS_WORD = /\bstatus\b/i;
/** A text that may be a `merge <n>`; verifyApproval decides whether it is exactly one. */
const MERGE_TEXT = /^\s*merge\b/i;

export function createSlackAdapter(deps: {
  settings: SlackSettings;
  store: Pick<Store, "recordEvent">;
  api: SlackApi;
  status: StatusSource;
  log: Logger;
}): SlackAdapter {
  const { settings, store, api, status, log } = deps;
  const channel = settings.slackChannelId;

  /** Every string Sam sends has the secrets replaced; a failed call is logged and thrown redacted. */
  const send = async <T>(call: string, run: (redact: <V>(value: V) => V) => Promise<T>) => {
    const redact = <V>(value: V): V =>
      JSON.parse(
        JSON.stringify(value, (_key, v: unknown) => (typeof v === "string" ? log.redact(v) : v)),
      );
    try {
      return await run(redact);
    } catch (error) {
      log.error("slack call failed", error, { call });
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(log.redact(`Slack ${call} failed: ${reason}`));
    }
  };
  const post = (message: SlackMessage) =>
    send("chat.postMessage", async (redact) => (await api.postMessage(redact(message))).ts);

  const answerStatus = async (): Promise<void> => {
    await post({ channel, ...statusAnswer(await status.read()) });
  };

  /** The configured workspace, app, channel and approver; anyone or anywhere else counts for nothing. */
  const counts = (origin: Origin): boolean =>
    origin.teamId === settings.slackTeamId &&
    origin.appId === settings.slackAppId &&
    origin.channelId === settings.slackChannelId &&
    origin.userId === settings.approverUserId;

  const handlers = new Map<string, ActionHandler>();

  /** What Sam does with an envelope that counts. Each branch is one kind of envelope. */
  const act = async (incoming: Exclude<Incoming, { kind: "other" }>): Promise<void> => {
    switch (incoming.kind) {
      case "command":
        if (incoming.command === STATUS_COMMAND) await answerStatus();
        return;
      case "mention":
        if (!incoming.fromBot && STATUS_WORD.test(incoming.text)) await answerStatus();
        return;
      case "message": {
        // A bot's or an app's text still reaches the handler, marked fromBot, so it is refused there.
        const handler = handlers.get(MERGE_ACTION_ID);
        if (handler && MERGE_TEXT.test(incoming.event.text)) await handler(incoming.event);
        return;
      }
      case "click": {
        if (incoming.link) return;
        const handler = handlers.get(incoming.event.actionId);
        if (handler) {
          await handler(incoming.event);
          return;
        }
        const reply = { channel: incoming.origin.channelId, user: incoming.origin.userId };
        await send("chat.postEphemeral", (redact) =>
          api.postEphemeral(redact({ ...reply, text: NOT_ACTIVE })),
        );
        return;
      }
    }
  };

  return {
    handle: async (body, ack) => {
      const incoming = parseEnvelope(body);
      if (incoming === undefined) {
        log.info("slack envelope without an id ignored");
        await ack();
        return;
      }
      let first: boolean;
      try {
        first = store.recordEvent({ id: incoming.id, source: "slack" });
      } catch (error) {
        // Not acknowledged: Slack sends it again, and it is recorded then.
        log.error("slack envelope not stored", error);
        return;
      }
      await ack();
      if (!first || incoming.kind === "other" || !counts(incoming.origin)) return;
      try {
        await act(incoming);
      } catch (error) {
        log.error("slack envelope failed", error, { kind: incoming.kind });
      }
    },
    registerAction: (actionId, handler) => {
      handlers.set(actionId, handler);
    },
    postCard: (card) => post({ channel, ...card }),
    updateCard: (ts, card) =>
      send("chat.update", (redact) => api.updateMessage(redact({ channel, ts, ...card }))),
    postInThread: (ts, card) => post({ channel, ...card, threadTs: ts }),
  };
}
