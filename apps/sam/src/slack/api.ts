/**
 * The Slack calls Sam makes: post, update in place, and a reply only one user sees. Bolt's
 * WebClient implements it in production (bolt.ts); the test fake in tests/support/slack.ts records it.
 */
import type { Block } from "../cards/index.js";

export interface SlackMessage {
  channel: string;
  /** The notification text. */
  text: string;
  blocks?: readonly Block[];
  /** Set to post in the thread of the message with this ts. */
  threadTs?: string;
}

export interface SlackApi {
  postMessage(message: SlackMessage): Promise<{ ts: string }>;
  updateMessage(message: SlackMessage & { ts: string }): Promise<void>;
  postEphemeral(message: { channel: string; user: string; text: string }): Promise<void>;
}
