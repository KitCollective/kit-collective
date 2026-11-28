import type { Queryable } from "./db.js";
import { ImageFetchError, type ImageFetcher } from "./image-fetcher.js";
import { type ImageStore, kitImageObjectKey } from "./image-store.js";
import { recordIssue } from "./issues.js";

/**
 * ingest.image — henter de kitbilleder, promoteren har lagt som URL-rækker (kit_image uden
 * object_key). Et billede, der fejler, blokerer aldrig kittet: det får en image_fetch_failed-fejl og
 * kan forsøges igen (retryFailedImages). Højst MAX_IMAGE_ATTEMPTS forsøg ad gangen, med backoff.
 */
export const MAX_IMAGE_ATTEMPTS = 3;

export type ImageWorkerDeps = {
  db: Queryable;
  fetcher: ImageFetcher;
  store: ImageStore;
  batchSize?: number;
  /** Pause mellem to billeder (ms) — høflighed over for FKA's CDN. */
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (event: string, data: Record<string, unknown>) => void;
};

export type ImageBatchOutcome = {
  claimed: number;
  stored: number;
  alreadyStored: number;
  failed: number;
  blocked: number;
  rateLimited: number;
  stoppedEarly: boolean;
};

type ClaimedImage = {
  id: string;
  kit_id: string;
  source_image_url: string;
  source_url_id: string;
  fka_kit_id: string;
  fetch_attempts: number;
};

async function claim(db: Queryable, size: number): Promise<ClaimedImage[]> {
  const result = await db.query<ClaimedImage>(
    `WITH picked AS (
       SELECT ki.id FROM kit_image ki
       WHERE ki.object_key IS NULL AND ki.source_url_id IS NOT NULL AND ki.fetch_attempts < $1
         AND (ki.last_attempt_at IS NULL
              OR ki.last_attempt_at < now() - make_interval(mins => power(2, ki.fetch_attempts)::int))
       ORDER BY ki.created_at, ki.sort_order
       LIMIT $2 FOR UPDATE OF ki SKIP LOCKED
     )
     UPDATE kit_image ki SET fetch_attempts = ki.fetch_attempts + 1, last_attempt_at = now()
     FROM picked p JOIN kit_image k2 ON k2.id = p.id JOIN source_url su ON su.id = k2.source_url_id
     WHERE ki.id = p.id
     RETURNING ki.id, ki.kit_id, ki.source_image_url, ki.source_url_id, su.external_id AS fka_kit_id,
               ki.fetch_attempts`,
    [MAX_IMAGE_ATTEMPTS, size],
  );
  return result.rows;
}

export async function processImageBatch(deps: ImageWorkerDeps): Promise<ImageBatchOutcome> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const items = await claim(deps.db, deps.batchSize ?? 10);
  const outcome: ImageBatchOutcome = {
    claimed: items.length,
    stored: 0,
    alreadyStored: 0,
    failed: 0,
    blocked: 0,
    rateLimited: 0,
    stoppedEarly: false,
  };
  const fingerprint = (id: string) => `image:image_fetch_failed:${id}`;
  for (const [index, item] of items.entries()) {
    if (index > 0 && (deps.delayMs ?? 1000) > 0) {
      await sleep(deps.delayMs ?? 1000);
    }
    try {
      const image = await deps.fetcher.fetchImage(item.source_image_url);
      const key = kitImageObjectKey(item.fka_kit_id, image.sha256, image.ext);
      const written = await deps.store.put(key, image.bytes, image.contentType);
      if (written) {
        outcome.stored += 1;
      } else {
        outcome.alreadyStored += 1;
      }
      await deps.db.query(
        `UPDATE kit_image SET object_key = $2, sha256 = $3, content_type = $4, byte_size = $5,
                width = $6, height = $7, fetched_at = now(), last_fetch_error = NULL
         WHERE id = $1`,
        [item.id, key, image.sha256, image.contentType, image.byteSize, image.width, image.height],
      );
      await deps.db.query(
        `UPDATE ingest_issue SET resolved_at = now(), resolved_by = 'system', resolution = 'auto: image stored'
         WHERE fingerprint = $1 AND resolved_at IS NULL`,
        [fingerprint(item.id)],
      );
    } catch (error) {
      const known = error instanceof ImageFetchError ? error : null;
      const message = error instanceof Error ? error.message : String(error);
      outcome.failed += 1;
      if (known?.kind === "blocked") {
        outcome.blocked += 1;
      }
      if (known?.kind === "rate_limited") {
        outcome.rateLimited += 1;
      }
      await deps.db.query("UPDATE kit_image SET last_fetch_error = $2 WHERE id = $1", [
        item.id,
        message.slice(0, 500),
      ]);
      await recordIssue(deps.db, {
        code: "image_fetch_failed",
        severity: "warning",
        stage: "image",
        sourceUrlId: item.source_url_id,
        entityKind: "kit_image",
        entityId: item.id,
        fingerprint: fingerprint(item.id),
        message: `Kit image could not be fetched: ${message}`.slice(0, 500),
        details: {
          imageUrl: item.source_image_url,
          kind: known?.kind ?? "unknown",
          httpStatus: known?.httpStatus ?? null,
          attempts: item.fetch_attempts,
          kitId: item.kit_id,
        },
      });
      deps.log?.("image.failed", { imageId: item.id, kind: known?.kind ?? "unknown" });
      // 429: stop batchen og lad backoff tage over; 403: fortsæt (andre billeder kan være fine).
      if (known?.kind === "rate_limited") {
        outcome.stoppedEarly = true;
        break;
      }
    }
  }
  if (items.length > 0) {
    deps.log?.("image.batch", { ...outcome });
  }
  return outcome;
}

/** Nulstiller forsøgene for billeder uden fil, så de hentes igen (alle, eller kun for ét job). */
export async function retryFailedImages(db: Queryable, jobId?: string): Promise<number> {
  const result = await db.query(
    `UPDATE kit_image ki SET fetch_attempts = 0, last_attempt_at = NULL
     WHERE ki.object_key IS NULL AND ki.fetch_attempts > 0
       AND ($1::uuid IS NULL OR ki.source_url_id IN (SELECT source_url_id FROM ingest_job_item WHERE job_id = $1))`,
    [jobId ?? null],
  );
  return result.rowCount ?? 0;
}
