import type { PushData } from "@kit/api-contract";

export const PUSH_SENDER = Symbol("PUSH_SENDER");

export type PushMessage = { to: string; title: string; body: string; data: PushData };

export type PushSendResult = {
  /** Tokens the push service says no longer reach an app; the caller forgets them. */
  unregistered: string[];
};

export interface PushSender {
  /** False for a fake: only a real sender is held back from unapproved copy. */
  readonly reachesPhones: boolean;
  send(messages: PushMessage[]): Promise<PushSendResult>;
}
