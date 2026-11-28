import { hostname } from "node:os";
import { Pool } from "pg";
import { withTlsDefault } from "./db.js";
import { type FetchBatchOutcome, processFetchBatch } from "./fetch-worker.js";
import { FsImageStore, FsRawStore } from "./file-store.js";
import { FirecrawlClient } from "./firecrawl-client.js";
import { ImageFetcher } from "./image-fetcher.js";
import { type ImageStore, R2ImageStore } from "./image-store.js";
import { processImageBatch } from "./image-worker.js";
import { finalizeJobs, processParseBatch } from "./parse-worker.js";
import { releaseStaleLocks } from "./queue.js";
import { applyR2EnvFile, r2StoreConfigured } from "./r2-env.js";
import { R2RawStore, type RawStore } from "./raw-store.js";
import { deliverPendingWebhooks } from "./webhooks.js";

/**
 * ingest-worker — én proces, der skiftevis kører fetch-køen, parse-køen, job-afslutning og
 * udgående webhooks. Konfiguration (se docs/runbooks/ingest-worker.md):
 *   DATABASE_URL, FIRECRAWL_API_KEY (hemmelig), INGEST_WEBHOOK_SECRET (hemmelig),
 *   R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, INGEST_RAW_BUCKET/R2_BUCKET,
 *   INGEST_WEBHOOK_URL, INGEST_PAGES_PER_SECOND (standard 1), INGEST_FETCH_ENABLED (standard true),
 *   INGEST_IMAGES_ENABLED, INGEST_IMAGE_BUCKET/R2_BUCKET, INGEST_IMAGE_CONTACT, INGEST_IMAGE_DELAY_MS,
 *   R2_ENV_FILE (valgfri sti til laneens R2-nøgler; overskriver process-env), INGEST_STORE_DIR
 *   (kun fallback når R2 ikke er konfigureret).
 */

function log(event: string, data: Record<string, unknown> = {}): void {
  // Struktureret log uden headere, nøgler eller forbindelsesstrenge.
  process.stdout.write(`${JSON.stringify({ at: new Date().toISOString(), event, ...data })}\n`);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  // R2_ENV_FILE: læs laneens R2-nøgler fra en eksisterende env-fil (ingen kopiering af hemmeligheder).
  const r2EnvFile = process.env.R2_ENV_FILE;
  if (r2EnvFile) {
    const applied = applyR2EnvFile(r2EnvFile, process.env, { override: true });
    log("r2.env_file", { keys: applied });
  }
  const pool = new Pool({ connectionString: withTlsDefault(required("DATABASE_URL")), max: 4 });
  const workerId = `${hostname()}:${process.pid}`;
  const fetchEnabled = process.env.INGEST_FETCH_ENABLED !== "false";
  const pagesPerSecond = Number(process.env.INGEST_PAGES_PER_SECOND ?? "1") || 1;
  const webhookUrl = process.env.INGEST_WEBHOOK_URL ?? null;
  const webhookSecret = process.env.INGEST_WEBHOOK_SECRET ?? "";
  // R2 vinder, når det er konfigureret. INGEST_STORE_DIR er kun lokal fallback (samme nøgler som i R2).
  const r2Ready = r2StoreConfigured();
  const storeDir = r2Ready ? null : process.env.INGEST_STORE_DIR || null;
  if (r2Ready && process.env.INGEST_STORE_DIR) {
    log("store.prefer_r2", { ignored: "INGEST_STORE_DIR" });
  }
  const rawStore: RawStore = storeDir ? new FsRawStore(storeDir) : R2RawStore.fromEnv();
  const scraper = fetchEnabled
    ? new FirecrawlClient({
        apiKey: required("FIRECRAWL_API_KEY"),
        minRequestIntervalMs: Number(process.env.INGEST_FIRECRAWL_MIN_INTERVAL_MS ?? "1000"),
      })
    : null;

  // Billeder hentes direkte fra FKA's CDN (ikke via Firecrawl) med en identificerende User-Agent.
  const imagesEnabled = process.env.INGEST_IMAGES_ENABLED !== "false";
  const imageStore: ImageStore | null = !imagesEnabled
    ? null
    : storeDir
      ? new FsImageStore(storeDir)
      : R2ImageStore.fromEnv();
  const imageFetcher = new ImageFetcher({
    userAgent:
      process.env.INGEST_IMAGE_USER_AGENT ||
      `KitCollectiveBot/1.0 (+mailto:${process.env.INGEST_IMAGE_CONTACT || "contact-missing"})`,
  });
  const imageDelayMs = Number(process.env.INGEST_IMAGE_DELAY_MS ?? "1000");
  // Kun til afgrænsede kørsler (pilot): afslut, når der ikke har været arbejde i et stykke tid.
  const exitWhenIdleMs = Number(process.env.INGEST_EXIT_WHEN_IDLE_SECONDS ?? "0") * 1000;
  let idleSince = Date.now();

  let stopping = false;
  const stop = () => {
    stopping = true;
    log("worker.stopping");
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  log("worker.started", { workerId, fetchEnabled, pagesPerSecond });

  let nextFetchAt = 0;
  let lastMaintenance = 0;
  while (!stopping) {
    let didWork = false;
    try {
      if (Date.now() - lastMaintenance > 60_000) {
        const released = await releaseStaleLocks(pool);
        if (released > 0) {
          log("queue.stale_released", { released });
        }
        lastMaintenance = Date.now();
      }
      if (scraper && Date.now() >= nextFetchAt) {
        const outcome: FetchBatchOutcome = await processFetchBatch({
          db: pool,
          scraper,
          rawStore,
          workerId,
          webhookUrl,
          log,
        });
        if (outcome.claimed > 0) {
          didWork = true;
          // Rate limit: en batch på n sider giver n / pagesPerSecond sekunders pause.
          const paceMs = (outcome.claimed / pagesPerSecond) * 1000;
          nextFetchAt = Date.now() + Math.max(paceMs, outcome.backoffMs);
        } else if (outcome.backoffMs > 0) {
          nextFetchAt = Date.now() + outcome.backoffMs;
        }
      }
      const parsed = await processParseBatch({ db: pool, rawStore, workerId, webhookUrl, log });
      didWork = didWork || parsed.claimed > 0;
      if (imageStore) {
        const images = await processImageBatch({
          db: pool,
          fetcher: imageFetcher,
          store: imageStore,
          delayMs: imageDelayMs,
          log,
        });
        didWork = didWork || images.claimed > 0;
      }
      const finished = await finalizeJobs(pool, webhookUrl);
      for (const job of finished) {
        log("job.finished", job);
      }
      if (webhookSecret) {
        await deliverPendingWebhooks(pool, { secret: webhookSecret });
      }
    } catch (error) {
      log("worker.error", { message: error instanceof Error ? error.message : String(error) });
      await sleep(10_000);
    }
    if (didWork) {
      idleSince = Date.now();
    } else {
      if (exitWhenIdleMs > 0 && Date.now() - idleSince > exitWhenIdleMs) {
        log("worker.idle_exit");
        break;
      }
      await sleep(2000);
    }
  }
  await pool.end();
  log("worker.stopped");
}

main().catch((error) => {
  log("worker.crashed", { message: error instanceof Error ? error.message : String(error) });
  process.exit(1);
});
