import { VISION_JSON_BODY_LIMIT_BYTES } from "../vision/vision-http-limits.js";

/** The API's HTTP server. `main.ts` and its test use this one value. */
export const apiServerOptions = {
  bodyLimit: VISION_JSON_BODY_LIMIT_BYTES,
  // Node's own default. Fastify's is 0, no limit.
  requestTimeout: 300_000,
};
