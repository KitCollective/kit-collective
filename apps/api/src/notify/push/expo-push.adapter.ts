import type { PushMessage, PushSender, PushSendResult } from "./push-sender.adapter.js";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
/** Expo takes at most this many messages in one request. */
const EXPO_BATCH = 100;
const REQUEST_TIMEOUT_MS = 10_000;

type Ticket = { status?: string; details?: { error?: string } };

/** Delivery through Expo's push service, which holds the Apple and Google keys. */
export class ExpoPushSender implements PushSender {
  readonly reachesPhones = true;

  constructor(
    private readonly accessToken: string | undefined = process.env.EXPO_ACCESS_TOKEN,
    private readonly request: typeof fetch = fetch,
  ) {}

  async send(messages: PushMessage[]): Promise<PushSendResult> {
    const unregistered: string[] = [];
    for (let start = 0; start < messages.length; start += EXPO_BATCH) {
      const batch = messages.slice(start, start + EXPO_BATCH);
      const response = await this.request(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
        },
        body: JSON.stringify(batch.map((message) => ({ ...message, sound: "default" }))),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`Expo push answered ${response.status}`);
      }
      // SAFETY: Expo's push answer; every field read below is optional and checked.
      const { data } = (await response.json()) as { data?: Ticket[] };
      // Tickets come back in the order the messages were sent.
      for (const [index, ticket] of (data ?? []).entries()) {
        const message = batch[index];
        if (message && ticket.details?.error === "DeviceNotRegistered") {
          unregistered.push(message.to);
        }
      }
    }
    return { unregistered };
  }
}
