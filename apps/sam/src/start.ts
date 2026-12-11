/**
 * Starting Sam: validate the config, then open and migrate the event store. No network and no
 * listener. Invalid config fails here, before the store file is touched, with ConfigError's message.
 * The logger knows the secret settings' values from the start, so no failure path can log them.
 */
import { type Clock, systemClock } from "./clock.js";
import { loadConfig, type SamConfig, samConfigSchema, secretValues } from "./config.js";
import { createLogger, type Logger } from "./log.js";
import { openStore, type Store } from "./store.js";

export interface Sam {
  config: SamConfig;
  store: Store;
  log: Logger;
  close(): void;
}

export function start(options: {
  env: Readonly<Record<string, string | undefined>>;
  dbPath: string;
  sink: (line: string) => void;
  clock?: Clock;
  /** Sam's schema, or one that extends it. */
  schema?: typeof samConfigSchema;
}): Sam {
  const clock = options.clock ?? systemClock;
  const schema = options.schema ?? samConfigSchema;
  const log = createLogger({
    sink: options.sink,
    secrets: secretValues(options.env, schema),
    clock,
  });

  let config: SamConfig;
  try {
    config = loadConfig(options.env, schema);
  } catch (error) {
    log.error("sam cannot start", error);
    throw error;
  }

  let store: Store;
  try {
    store = openStore(options.dbPath, clock);
  } catch (error) {
    log.error("sam cannot start", error, { dbPath: options.dbPath });
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      log.redact(`Sam cannot start: the event store at ${options.dbPath} did not open: ${reason}`),
    );
  }

  log.info("sam started", { enabled: config.enabled, schemaVersion: store.schemaVersion() });
  return { config, store, log, close: () => store.close() };
}
