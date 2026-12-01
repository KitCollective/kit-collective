import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { MatchService } from "../../dist/match/match.service.js";

/**
 * Saving a jersey or opening it for bids answers before the jersey has been matched against wishes.
 * Call this once after `app.init()`, and await the returned function after such a request: the
 * Matches are then stored and their pushes handed to the sender. Without it a test that looks at
 * either one races the matcher.
 *
 * Covers the in-process queue only, which is what runs without `REDIS_URL`.
 */
export function trackMatching(app: NestFastifyApplication): () => Promise<void> {
  const service = app.get(MatchService, { strict: false });
  const match = service.processSaveMatchJob.bind(service);
  const runs: Promise<void>[] = [];
  service.processSaveMatchJob = (payload) => {
    const run = match(payload);
    runs.push(run);
    return run;
  };

  return async () => {
    // The request queued the job with setImmediate before it answered, so it starts before this.
    await new Promise((resolve) => setImmediate(resolve));
    await Promise.all(runs.splice(0));
  };
}
