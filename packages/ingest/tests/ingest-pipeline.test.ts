import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { processFetchBatch } from "../src/fetch-worker.js";
import type {
  FetchLike,
  FirecrawlBatchResult,
  FirecrawlDocument,
} from "../src/firecrawl-client.js";
import { parseFkaUrl } from "../src/fka-url.js";
import { verifySignature } from "../src/hmac.js";
import { controlIngestJob, createIngestJob, getIngestJob } from "../src/jobs.js";
import { finalizeJobs, processParseBatch } from "../src/parse-worker.js";
import { MemoryRawStore } from "../src/raw-store.js";
import { upsertSourceUrl } from "../src/registry.js";
import { upsertSourceUrlMatch } from "../src/source-url-match.js";
import { deliverPendingWebhooks } from "../src/webhooks.js";
import { freshDatabase } from "./test-database.js";

const markdown = readFileSync(
  fileURLToPath(
    new URL(
      "./fixtures/fka-inverness-caledonian-thistle-2010-11-away-kit-343176.md",
      import.meta.url,
    ),
  ),
  "utf8",
);

/** Test helper: the value must exist. */
function must<T>(value: T | null | undefined, what = "value"): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${what}`);
  }
  return value;
}

const FKA = "https://www.footballkitarchive.com";
const INVERNESS = `${FKA}/inverness-caledonian-thistle-2010-11-away-kit-343176/`;
const HOME = `${FKA}/inverness-caledonian-thistle-2010-11-home-kit-78241/`;
const NOT_FOUND = `${FKA}/inverness-caledonian-thistle-2011-12-home-kit-90001/`;
const RATE_LIMITED = `${FKA}/inverness-caledonian-thistle-2011-12-away-kit-90002/`;
const MISSING = `${FKA}/inverness-caledonian-thistle-2011-12-third-kit-90003/`;
const BLOCKED = [1, 2, 3, 4].map((n) => `${FKA}/blocked-fc-2012-13-home-${n}-kit-9100${n}/`);
const WEBHOOK_URL = "https://hooks.example.test/ingest";

function doc(
  url: string,
  statusCode: number,
  body: Partial<FirecrawlDocument> = {},
): FirecrawlDocument {
  return {
    sourceUrl: url,
    statusCode,
    rawHtml: null,
    markdown: null,
    title: null,
    scrapeId: null,
    error: null,
    creditsUsed: 1,
    ...body,
  };
}

class FakeScraper {
  readonly requests: string[][] = [];
  constructor(private readonly respond: (urls: string[]) => FirecrawlDocument[]) {}
  async batchScrape(urls: string[]): Promise<FirecrawlBatchResult> {
    this.requests.push(urls);
    const documents = this.respond(urls);
    return {
      batchId: `b${this.requests.length}`,
      status: "completed",
      creditsUsed: null,
      documents,
      invalidUrls: [],
    };
  }
}

describe("ingest pipeline (local test database, mocked Firecrawl)", () => {
  let pool: Pool;
  let orgId: string;
  const rawStore = new MemoryRawStore();

  beforeAll(async () => {
    pool = await freshDatabase();
    const country = await pool.query<{ id: string }>(
      "INSERT INTO country (iso3166) VALUES ('GB-SCT') RETURNING id",
    );
    const club = await pool.query<{ id: string }>(
      "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
      [country.rows[0]?.id],
    );
    orgId = must(club.rows[0]?.id, "club id");
    await pool.query(
      `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
       VALUES ('club', $1, 'en', 'label', 'Inverness Caledonian Thistle')`,
      [orgId],
    );
    const season = await pool.query<{ id: string }>(
      "SELECT id FROM canonical_season WHERE label = '2010/11'",
    );
    const orgSeason = await pool.query<{ id: string }>(
      "INSERT INTO organization_season (organization_id, season_id) VALUES ($1, $2) RETURNING id",
      [orgId, season.rows[0]?.id],
    );
    for (const url of [INVERNESS, HOME, NOT_FOUND, RATE_LIMITED, MISSING, ...BLOCKED]) {
      const facts = parseFkaUrl(url);
      if (!facts) throw new Error(`bad fixture url ${url}`);
      const id = await upsertSourceUrl(pool, facts);
      if (url === INVERNESS) {
        await upsertSourceUrlMatch(pool, {
          sourceUrlId: id,
          organizationId: orgId,
          organizationSeasonId: must(orgSeason.rows[0]?.id, "organization season"),
          kitId: null,
          matchStatus: "season_matched",
          matchMethod: "csv_import",
          expectedSeasonLabel: "2010/11",
          expectedType: "away",
          expectedGkSlot: 0,
          expectedVariantSlug: "",
          expectedOrdinal: 1,
        });
      }
    }
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("dry-run estimates without creating a job", async () => {
    const summary = await createIngestJob(pool, {
      scope: { kind: "urls", urls: [INVERNESS, HOME] },
      mode: "fetch",
      dryRun: true,
    });
    expect(summary).toMatchObject({ id: null, dryRun: true, itemTotal: 2, creditsEstimated: 2 });
    const jobs = await pool.query("SELECT count(*)::int AS n FROM ingest_job");
    expect(jobs.rows[0]?.n).toBe(0);
  });

  it("fetches a batch, handles 404/429/missing and promotes the Inverness kit", async () => {
    const job = await createIngestJob(pool, {
      scope: { kind: "urls", urls: [INVERNESS, HOME, NOT_FOUND, RATE_LIMITED, MISSING] },
      mode: "fetch",
      maxCredits: 50,
      callbackUrl: WEBHOOK_URL,
    });
    expect(job.itemTotal).toBe(5);
    const scraper = new FakeScraper((urls) =>
      urls.flatMap((url) => {
        if (url === INVERNESS)
          return [doc(url, 200, { markdown, rawHtml: "<html><body>kit</body></html>" })];
        if (url === HOME) return [doc(url, 200, { markdown: "# Inverness home\n\nno fact table" })];
        if (url === NOT_FOUND) return [doc(url, 404)];
        if (url === RATE_LIMITED) return [doc(url, 429)];
        return [];
      }),
    );
    const outcome = await processFetchBatch({ db: pool, scraper, rawStore, workerId: "test" });
    expect(scraper.requests[0]).toHaveLength(5);
    expect(outcome).toMatchObject({ claimed: 5, fetched: 2, failed: 1, blocked403: 0 });
    expect(outcome.retried).toBe(2);
    expect(rawStore.objects.size).toBeGreaterThanOrEqual(2);

    const parsed = await processParseBatch({ db: pool, rawStore, workerId: "test" });
    expect(parsed).toMatchObject({ claimed: 2, validated: 1, quarantined: 1 });

    const kit = await pool.query<{
      type: string;
      organization_season_id: string | null;
      fka: string;
    }>(
      `SELECT k.type, k.organization_season_id, ks.external_id AS fka FROM kit k
       JOIN kit_source ks ON ks.kit_id = k.id AND ks.source = 'fka'`,
    );
    expect(kit.rows).toHaveLength(1);
    expect(kit.rows[0]).toMatchObject({ type: "away", fka: "343176" });
    expect(kit.rows[0]?.organization_season_id).not.toBeNull();
    const images = await pool.query("SELECT role, rights, visibility FROM kit_image");
    expect(images.rows).toEqual([
      { role: "primary", rights: "unresolved", visibility: "admin_only" },
    ]);
    const match = await pool.query<{ match_status: string }>(
      `SELECT m.match_status FROM source_url_match m JOIN source_url su ON su.id = m.source_url_id
       WHERE su.external_id = '343176'`,
    );
    expect(match.rows[0]?.match_status).toBe("kit_linked");
    const issues = await pool.query<{ code: string }>(
      "SELECT DISTINCT code FROM ingest_issue WHERE resolved_at IS NULL ORDER BY code",
    );
    const codes = issues.rows.map((r) => r.code);
    expect(codes).toContain("unmapped_competition");
    expect(codes).toContain("not_a_kit_page");

    const view = await getIngestJob(pool, must(job.id));
    // Firecrawl counts every returned page (404/429 too); the missing URL costs nothing.
    expect(view?.creditsUsed).toBe(4);
  });

  it("re-parses stored pages without refetching and without duplicating the kit", async () => {
    const job = await createIngestJob(pool, {
      scope: { kind: "url", url: INVERNESS },
      mode: "reparse",
    });
    expect(job.itemTotal).toBe(1);
    const parsed = await processParseBatch({ db: pool, rawStore, workerId: "test" });
    expect(parsed.validated).toBe(1);
    const kits = await pool.query("SELECT count(*)::int AS n FROM kit");
    expect(kits.rows[0]?.n).toBe(1);
  });

  it("auto-pauses a job after more than three 403s in one batch and signs the webhook", async () => {
    const job = await createIngestJob(pool, {
      scope: { kind: "urls", urls: BLOCKED },
      mode: "fetch",
      callbackUrl: WEBHOOK_URL,
    });
    const scraper = new FakeScraper((urls) => urls.map((url) => doc(url, 403)));
    // The earlier job still has pending retries; run until the blocked job has been processed.
    let outcome = await processFetchBatch({ db: pool, scraper, rawStore, workerId: "test" });
    for (let i = 0; i < 3 && outcome.jobId !== job.id; i += 1) {
      await pool.query("UPDATE ingest_job_item SET next_attempt_at = NULL");
      outcome = await processFetchBatch({ db: pool, scraper, rawStore, workerId: "test" });
    }
    expect(outcome.blocked403).toBe(4);
    expect(outcome.jobPausedReason).toBeTruthy();
    const view = await getIngestJob(pool, must(job.id));
    expect(view?.status).toBe("paused_blocked");

    const sent: { headers: Record<string, string>; body: string }[] = [];
    const fetch: FetchLike = async (_url, init) => {
      sent.push({ headers: init?.headers ?? {}, body: init?.body ?? "" });
      return { status: 200, ok: true, json: async () => ({}), text: async () => "" };
    };
    const delivered = await deliverPendingWebhooks(pool, {
      secret: "whsec",
      fetch,
      nowSeconds: () => 1_800_000_000,
    });
    expect(delivered.delivered).toBeGreaterThanOrEqual(1);
    const blocked = sent.find((s) => s.headers["X-KC-Event"] === "job.blocked");
    expect(blocked).toBeDefined();
    const ts = must(blocked?.headers["x-kc-timestamp"], "timestamp header");
    expect(
      verifySignature({
        secret: "whsec",
        payload: `${ts}.${blocked?.body}`,
        timestamp: ts,
        signature: blocked?.headers["x-kc-signature"],
        nowSeconds: 1_800_000_000,
      }).ok,
    ).toBe(true);

    expect(await controlIngestJob(pool, must(job.id), "resume")).toMatchObject({
      status: "queued",
    });
    expect(await controlIngestJob(pool, must(job.id), "pause")).toMatchObject({
      status: "paused",
    });
    expect(await controlIngestJob(pool, must(job.id), "cancel")).toMatchObject({
      status: "cancelled",
    });
  });

  it("pauses at the credit cap", async () => {
    await pool.query(
      "UPDATE ingest_job SET status = 'cancelled' WHERE status IN ('queued', 'running', 'paused')",
    );
    const job = await createIngestJob(pool, {
      scope: { kind: "urls", urls: [NOT_FOUND, MISSING] },
      mode: "fetch",
      refetch: true,
      maxCredits: 1,
    });
    await pool.query("UPDATE ingest_job SET credits_used = 1 WHERE id = $1", [job.id]);
    const scraper = new FakeScraper(() => []);
    const outcome = await processFetchBatch({ db: pool, scraper, rawStore, workerId: "test" });
    expect(outcome.jobPausedReason).toBe("credit_cap_reached");
    expect(scraper.requests).toHaveLength(0);
  });

  it("finalizes finished jobs", async () => {
    const done = await finalizeJobs(pool, null);
    expect(Array.isArray(done)).toBe(true);
  });
});
