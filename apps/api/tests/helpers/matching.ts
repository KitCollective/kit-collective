import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { CollectionService } from "../../dist/collection/collection.service.js";
import { MatchService } from "../../dist/match/match.service.js";

/**
 * Saving a jersey or opening it for bids answers before the jersey has been matched against wishes,
 * and before those who have it as Favorit are told that it opened. Call this once after
 * `app.init()`, and await the returned function after such a request: the Matches are then stored,
 * and their pushes and mails and the Favorit pushes handed to the sender and mailer. Without it a
 * test that looks at any of them races the background work.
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

  // The request starts the Favorit pushes without waiting for them too. Private, so by name.
  const collections = app.get(CollectionService, { strict: false });
  const tellFavoriters = collections["pushFavoritersOfOpened"].bind(collections);
  collections["pushFavoritersOfOpened"] = (ownerId: string, jerseyId: string) => {
    const run = tellFavoriters(ownerId, jerseyId);
    runs.push(run);
    return run;
  };

  return async () => {
    // The request queued the job with setImmediate before it answered, so it starts before this.
    await new Promise((resolve) => setImmediate(resolve));
    await Promise.all(runs.splice(0));
  };
}
