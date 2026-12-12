/**
 * Starts Sam's Slack side on a started Sam: one adapter over one connection. A connection that
 * fails stops start with a reason that is redacted before it is logged or thrown.
 */
import type { Sam } from "../start.js";
import { createSlackAdapter, type SlackAdapter, type StatusSource } from "./adapter.js";
import { boltConnection, type SlackConnection } from "./bolt.js";

export async function startSlack(
  sam: Pick<Sam, "config" | "store" | "log">,
  options: {
    status: StatusSource;
    /** Tests pass a connection that does not reach Slack. */
    connect?: (tokens: { botToken: string; appToken: string }) => SlackConnection;
  },
): Promise<{ adapter: SlackAdapter; stop(): Promise<void> }> {
  const { config, store, log } = sam;
  const connect = options.connect ?? ((tokens) => boltConnection({ ...tokens, log }));
  const connection = connect({ botToken: config.slackBotToken, appToken: config.slackAppToken });
  const adapter = createSlackAdapter({
    settings: config,
    store,
    api: connection.api,
    status: options.status,
    log,
  });
  try {
    await connection.start(adapter.handle);
  } catch (error) {
    log.error("sam cannot connect to slack", error);
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(log.redact(`Sam cannot connect to Slack: ${reason}`));
  }
  log.info("slack connected");
  return { adapter, stop: () => connection.stop() };
}
