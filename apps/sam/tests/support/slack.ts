export interface PostedMessage {
  channel: string;
  text: string;
  ts: string;
}

export interface FakeSlack {
  postMessage(message: { channel: string; text: string }): Promise<{ ts: string }>;
  readonly posted: readonly PostedMessage[];
}

/** Records what Sam posts; each message gets the next timestamp, as Slack's ts is unique. */
export function fakeSlack(): FakeSlack {
  const posted: PostedMessage[] = [];
  return {
    postMessage: async ({ channel, text }) => {
      const ts = `1765443600.${String(posted.length + 1).padStart(6, "0")}`;
      posted.push({ channel, text, ts });
      return { ts };
    },
    posted,
  };
}
