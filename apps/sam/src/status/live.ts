/**
 * Builds Sam's live T3 side from its settings: one transport, one read-mode client, the status
 * source and the hub watch. With neither SAM_T3_MCP_URL nor SAM_T3_TOKEN set there is no live side
 * (undefined), and Sam keeps showing an empty status. With only one of the two set it refuses to
 * start, naming the missing variable, because half a connection is a mistake, not a choice.
 */
import type { Clock } from "../clock.js";
import { ConfigError, type SamConfig } from "../config.js";
import type { Logger } from "../log.js";
import type { StatusSource } from "../slack/status.js";
import type { Store } from "../store.js";
import { createHttpTransport, createT3Client } from "../t3-client/index.js";
import { createHubWatch, type HubWatch } from "./hub-watch.js";
import { createLiveStatusSource } from "./live-status.js";

/** How long one call to the hub may take before the hub counts as silent. */
export const CALL_TIMEOUT_MS = 15_000;

export type LiveSettings = Pick<
  SamConfig,
  "t3McpUrl" | "t3Token" | "t3Mode" | "t3ProjectId" | "t3TokenEndsAt"
>;

export interface LiveT3 {
  status: StatusSource;
  watch: HubWatch;
}

export function createLiveT3(options: {
  config: LiveSettings;
  clock: Clock;
  log: Logger;
  store: Pick<Store, "firstSeen" | "recordEvent">;
  /** Tests pass a fetch that does not reach the network. */
  fetch?: typeof fetch;
}): LiveT3 | undefined {
  const { config, clock, log, store } = options;
  if (config.t3McpUrl === undefined && config.t3Token === undefined) return undefined;
  if (config.t3McpUrl === undefined) {
    throw new ConfigError(["SAM_T3_MCP_URL: required when SAM_T3_TOKEN is set"]);
  }
  if (config.t3Token === undefined) {
    throw new ConfigError(["SAM_T3_TOKEN: required when SAM_T3_MCP_URL is set"]);
  }

  const client = createT3Client({
    transport: createHttpTransport({
      url: config.t3McpUrl,
      token: config.t3Token,
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    }),
    mode: config.t3Mode,
    projectId: config.t3ProjectId,
    timeoutMs: CALL_TIMEOUT_MS,
    logger: log,
  });
  const watch = createHubWatch({
    client,
    clock,
    log,
    store,
    tokenEndsAt: config.t3TokenEndsAt,
  });
  if (config.t3TokenEndsAt === undefined) {
    log.info("t3 token end date not set, no expiry card will be posted");
  }
  return { status: createLiveStatusSource({ client, clock, log, observer: watch }), watch };
}
