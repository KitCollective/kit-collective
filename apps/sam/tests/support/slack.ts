import type { SlackApi, SlackMessage } from "../../src/slack/api.js";

export interface PostedMessage extends SlackMessage {
  ts: string;
}

export interface UpdatedMessage extends SlackMessage {
  ts: string;
}

export interface EphemeralMessage {
  channel: string;
  user: string;
  text: string;
}

export interface FakeSlack extends SlackApi {
  readonly posted: readonly PostedMessage[];
  readonly updated: readonly UpdatedMessage[];
  readonly ephemeral: readonly EphemeralMessage[];
}

/** Records what Sam posts; each message gets the next timestamp, as Slack's ts is unique. */
export function fakeSlack(): FakeSlack {
  const posted: PostedMessage[] = [];
  const updated: UpdatedMessage[] = [];
  const ephemeral: EphemeralMessage[] = [];
  return {
    postMessage: async (message) => {
      const ts = `1765443600.${String(posted.length + 1).padStart(6, "0")}`;
      posted.push({ ...message, ts });
      return { ts };
    },
    updateMessage: async (message) => {
      updated.push(message);
    },
    postEphemeral: async (message) => {
      ephemeral.push(message);
    },
    posted,
    updated,
    ephemeral,
  };
}
