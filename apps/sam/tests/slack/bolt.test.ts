import { SocketModeReceiver } from "@slack/bolt";
import { afterEach, describe, expect, test } from "vitest";
import { renderCard } from "../../src/cards/index.js";
import { boltConnection, slackApiFrom } from "../../src/slack/index.js";
import { APP_TOKEN, BOT_TOKEN, envelope, textAt, type World, world } from "./harness.js";

let w: World | undefined;
afterEach(() => {
  w?.close();
  w = undefined;
});

/** Bolt's receiver, with start stubbed so nothing connects; envelopes are emitted as its client does. */
function offlineReceiver(): SocketModeReceiver {
  const receiver = new SocketModeReceiver({ appToken: APP_TOKEN });
  receiver.start = async () => ({ ok: true });
  return receiver;
}

/** Emits a recorded envelope the way @slack/socket-mode's client does, and waits for Bolt. */
async function emitEnvelope(
  receiver: SocketModeReceiver,
  name: string,
  ack: () => Promise<void>,
): Promise<void> {
  const recorded = envelope(name);
  const listeners = receiver.client.listeners("slack_event");
  await Promise.all(
    listeners.map((listener) =>
      listener({
        ack,
        envelope_id: recorded.envelope_id,
        type: recorded.type,
        body: recorded.payload,
      }),
    ),
  );
}

describe("Bolt's Socket Mode receiver hands each envelope to Sam, which stores it before acking", () => {
  test("a recorded /sam through Bolt is stored, then acked, then answered", async () => {
    const sam = world();
    w = sam;
    const receiver = offlineReceiver();
    const connection = boltConnection({
      botToken: BOT_TOKEN,
      appToken: APP_TOKEN,
      log: sam.log,
      receiver,
    });
    await connection.start(sam.adapter.handle);
    const acks: boolean[] = [];

    await emitEnvelope(receiver, "slash-command-sam", async () => {
      const triggerId = textAt(envelope("slash-command-sam").payload, "trigger_id");
      acks.push(sam.store.firstSeen(`slack-command:${triggerId}`) !== undefined);
    });

    expect(acks).toEqual([true]);
    expect(sam.slack.posted).toHaveLength(1);
  });
});

describe("Bolt's WebClient behind the SlackApi", () => {
  function recordingChat() {
    const calls: { method: string; args: unknown }[] = [];
    return {
      calls,
      chat: {
        postMessage: async (args: unknown): Promise<{ ok: boolean; ts?: string }> => {
          calls.push({ method: "postMessage", args });
          return { ok: true, ts: "1765443600.000001" };
        },
        update: async (args: unknown) => {
          calls.push({ method: "update", args });
          return { ok: true };
        },
        postEphemeral: async (args: unknown) => {
          calls.push({ method: "postEphemeral", args });
          return { ok: true };
        },
      },
    };
  }

  const card = renderCard("problem", { problem: "notice" });

  test("postMessage, in a thread or not, is chat.postMessage", async () => {
    const { calls, chat } = recordingChat();
    const api = slackApiFrom({ chat });

    const plain = await api.postMessage({ channel: "C0123ABCD45", ...card });
    await api.postMessage({ channel: "C0123ABCD45", ...card, threadTs: plain.ts });

    expect(plain).toEqual({ ts: "1765443600.000001" });
    expect(calls).toEqual([
      { method: "postMessage", args: { channel: "C0123ABCD45", ...card } },
      {
        method: "postMessage",
        args: { channel: "C0123ABCD45", ...card, thread_ts: "1765443600.000001" },
      },
    ]);
  });

  test("updateMessage is chat.update and postEphemeral is chat.postEphemeral", async () => {
    const { calls, chat } = recordingChat();
    const api = slackApiFrom({ chat });

    await api.updateMessage({ channel: "C0123ABCD45", ts: "1765443600.000001", ...card });
    await api.postEphemeral({ channel: "C0123ABCD45", user: "U0123ABCD45", text: "x" });

    expect(calls).toEqual([
      { method: "update", args: { channel: "C0123ABCD45", ts: "1765443600.000001", ...card } },
      { method: "postEphemeral", args: { channel: "C0123ABCD45", user: "U0123ABCD45", text: "x" } },
    ]);
  });

  test("a post Slack answers without a ts is an error", async () => {
    const { chat } = recordingChat();
    chat.postMessage = async () => ({ ok: true });

    await expect(
      slackApiFrom({ chat }).postMessage({ channel: "C0123ABCD45", ...card }),
    ).rejects.toThrow("chat.postMessage returned no ts");
  });
});
