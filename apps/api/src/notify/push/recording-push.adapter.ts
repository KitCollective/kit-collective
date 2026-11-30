import type { PushMessage, PushSender, PushSendResult } from "./push-sender.adapter.js";

/** Sends nothing. The default everywhere but a lane that opts in, so no test reaches a phone. */
export class RecordingPushSender implements PushSender {
  readonly reachesPhones: boolean = false;
  readonly sent: PushMessage[] = [];

  async send(messages: PushMessage[]): Promise<PushSendResult> {
    this.sent.push(...messages);
    return { unregistered: [] };
  }
}
