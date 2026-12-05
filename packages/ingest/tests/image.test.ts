import { createHash } from "node:crypto";
import { retryFailedImages } from "@kit/ingest-core";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseFkaKitPage } from "../src/fka-kit-parser.js";
import {
  ImageFetchError,
  ImageFetcher,
  type ImageFetchLike,
  imageDimensions,
  isAllowedImageUrl,
} from "../src/image-fetcher.js";
import { kitImageObjectKey, MemoryImageStore } from "../src/image-store.js";
import { processImageBatch } from "../src/image-worker.js";
import { freshDatabase } from "./test-database.js";

const IMG = "https://www.footballkitarchive.com/cdn/2025/01/12/ICT1011AwayFull.jpg";
const IMG2 = "https://cdn.footballkitarchive.com/2025/01/12/extra.png";
const UA = "KitCollectiveBot/1.0 (+mailto:test@example.test)";

/** Minimal PNG: signature + IHDR for the given size. */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

/** SOI + SOF0 for a 300x200 JPEG. */
function jpeg(): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08], 0);
  const view = new DataView(bytes.buffer);
  view.setUint16(7, 200);
  view.setUint16(9, 300);
  return bytes;
}

function response(status: number, body: Uint8Array | string, contentType: string) {
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (n: string) => (n.toLowerCase() === "content-type" ? contentType : null) },
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  };
}

describe("ImageFetcher (mocked HTTP)", () => {
  it("only accepts FKA CDN addresses", () => {
    expect(isAllowedImageUrl(IMG)).toBe(true);
    expect(isAllowedImageUrl(IMG2)).toBe(true);
    expect(isAllowedImageUrl("https://www.footballkitarchive.com/other/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("http://cdn.footballkitarchive.com/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://evil.example/cdn/x.jpg")).toBe(false);
  });

  it("downloads, hashes and measures an image with an identifying user agent and no cookies", async () => {
    const calls: Parameters<ImageFetchLike>[] = [];
    const bytes = png(120, 80);
    const fetcher = new ImageFetcher({
      userAgent: UA,
      fetch: async (...args) => {
        calls.push(args);
        return response(200, bytes, "image/png");
      },
    });
    const image = await fetcher.fetchImage(IMG);
    expect(image).toMatchObject({
      contentType: "image/png",
      ext: "png",
      width: 120,
      height: 80,
      byteSize: 33,
    });
    expect(image.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    const headers = calls[0]?.[1].headers ?? {};
    expect(headers["User-Agent"]).toBe(UA);
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain("cookie");
  });

  it("rejects 403, 429, 404, HTML bodies, oversize and foreign hosts without retrying", async () => {
    const make = (res: ReturnType<typeof response>) =>
      new ImageFetcher({ userAgent: UA, maxBytes: 100, fetch: async () => res });
    await expect(make(response(403, "", "text/html")).fetchImage(IMG)).rejects.toMatchObject({
      kind: "blocked",
    });
    await expect(make(response(429, "", "text/html")).fetchImage(IMG)).rejects.toMatchObject({
      kind: "rate_limited",
    });
    await expect(make(response(404, "", "text/html")).fetchImage(IMG)).rejects.toMatchObject({
      kind: "not_found",
    });
    await expect(
      make(response(200, "<html>Just a moment...</html>", "text/html")).fetchImage(IMG),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      make(response(200, new Uint8Array(500), "image/jpeg")).fetchImage(IMG),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      make(response(200, png(1, 1), "image/png")).fetchImage("https://evil.example/x.png"),
    ).rejects.toBeInstanceOf(ImageFetchError);
  });

  it("reads dimensions from jpeg and png headers", () => {
    expect(imageDimensions(jpeg(), "image/jpeg")).toEqual({ width: 300, height: 200 });
    expect(imageDimensions(png(7, 9), "image/png")).toEqual({ width: 7, height: 9 });
  });

  it("builds the R2 key kits/fka/{id}/{sha256}.{ext}", () => {
    expect(kitImageObjectKey("343176", "abc", "jpg")).toBe("kits/fka/343176/abc.jpg");
  });
});

describe("parser: images of the kit page only", () => {
  it("accepts the www /cdn/ host and ignores related-kit grids in markdown", () => {
    const markdown = `# Kit

![Kit](${IMG})

| | |
| --- | --- |
| Team | [Inverness Caledonian Thistle](https://www.footballkitarchive.com/inverness-caledonian-thistle-kits-t1001/) |
| Season | 10-11 |
| Type | Away |

![Back](${IMG2})

## Related kits

![Other kit](https://www.footballkitarchive.com/cdn/2025/01/12/OtherKitFull.jpg)
`;
    const outcome = parseFkaKitPage({
      url: "https://www.footballkitarchive.com/inverness-caledonian-thistle-2010-11-away-kit-343176/",
      markdown,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.candidate.imageUrl).toBe(IMG);
    expect(outcome.candidate.extraImageUrls).toEqual([IMG2]);
  });
});

describe("ingest.image worker (local test database, mocked HTTP and R2)", () => {
  let pool: Pool;
  const kitIds: string[] = [];
  const imageIds: string[] = [];

  beforeAll(async () => {
    pool = await freshDatabase();
    const country = await pool.query<{ id: string }>(
      "INSERT INTO country (iso3166) VALUES ('DK') RETURNING id",
    );
    const club = await pool.query<{ id: string }>(
      "INSERT INTO club (country_id) VALUES ($1) RETURNING id",
      [country.rows[0]?.id],
    );
    const season = await pool.query<{ id: string }>(
      "SELECT id FROM canonical_season WHERE label = '2010/11'",
    );
    const orgSeason = await pool.query<{ id: string }>(
      "INSERT INTO organization_season (organization_id, season_id) VALUES ($1, $2) RETURNING id",
      [club.rows[0]?.id, season.rows[0]?.id],
    );
    const league = await pool.query<{ id: string }>(
      "INSERT INTO league (country_id) VALUES ($1) RETURNING id",
      [country.rows[0]?.id],
    );
    const legacySeason = await pool.query<{ id: string }>(
      `INSERT INTO season (league_id, label, starts_on, ends_on, calendar_kind)
       VALUES ($1, '2010/11', '2010-07-01', '2011-06-30', 'split_year') RETURNING id`,
      [league.rows[0]?.id],
    );
    // Two kits, each with its own FKA page and image URL.
    for (const [n, fkaId] of [
      [1, "343176"],
      [2, "343177"],
    ] as const) {
      const su = await pool.query<{ id: string }>(
        `INSERT INTO source_url (source, external_id, url, slug, slug_stem, item_kind, status)
         VALUES ('fka', $1, $2, $3, $3, 'kit', 'new') RETURNING id`,
        [
          fkaId,
          `https://www.footballkitarchive.com/x-2010-11-away-kit-${fkaId}/`,
          `x-2010-11-away-kit-${fkaId}`,
        ],
      );
      const kit = await pool.query<{ id: string }>(
        `INSERT INTO kit (club_id, season_id, type, organization_season_id, ordinal)
         VALUES ($1, $4, 'away', $2, $3) RETURNING id`,
        [club.rows[0]?.id, orgSeason.rows[0]?.id, n, legacySeason.rows[0]?.id],
      );
      if (!kit.rows[0]) {
        throw new Error("kit seed failed");
      }
      kitIds.push(kit.rows[0].id);
      const img = await pool.query<{ id: string }>(
        `INSERT INTO kit_image (kit_id, role, sort_order, source_image_url, source_url_id)
         VALUES ($1, 'primary', 0, $2, $3) RETURNING id`,
        [kit.rows[0].id, `https://www.footballkitarchive.com/cdn/img-${n}.png`, su.rows[0]?.id],
      );
      imageIds.push(img.rows[0]?.id ?? "");
    }
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("stores the first image, records a retryable issue for the blocked one and continues", async () => {
    const store = new MemoryImageStore();
    const sleep = vi.fn(async () => undefined);
    const fetcher = new ImageFetcher({
      userAgent: UA,
      fetch: async (url) =>
        url.endsWith("img-1.png")
          ? response(200, png(640, 480), "image/png")
          : response(403, "", "text/html"),
    });
    const outcome = await processImageBatch({ db: pool, fetcher, store, delayMs: 500, sleep });
    expect(outcome).toMatchObject({
      claimed: 2,
      stored: 1,
      failed: 1,
      blocked: 1,
      stoppedEarly: false,
    });
    expect(sleep).toHaveBeenCalledWith(500);

    const ok = await pool.query(
      "SELECT object_key, sha256, content_type, byte_size, width, height, fetched_at FROM kit_image WHERE id = $1",
      [imageIds[0]],
    );
    const row = ok.rows[0];
    expect(row.object_key).toMatch(/^kits\/fka\/343176\/[0-9a-f]{64}\.png$/);
    expect(row).toMatchObject({ content_type: "image/png", width: 640, height: 480 });
    expect(row.fetched_at).not.toBeNull();
    expect(store.objects.has(row.object_key)).toBe(true);

    const issue = await pool.query(
      "SELECT code, severity, stage, details FROM ingest_issue WHERE entity_id = $1 AND resolved_at IS NULL",
      [imageIds[1]],
    );
    expect(issue.rows[0]).toMatchObject({
      code: "image_fetch_failed",
      severity: "warning",
      stage: "image",
    });
    expect(issue.rows[0].details).toMatchObject({ kind: "blocked", httpStatus: 403 });
    // The kit still exists.
    expect((await pool.query("SELECT 1 FROM kit WHERE id = $1", [kitIds[1]])).rowCount).toBe(1);
  });

  it("retries failed images and resolves the issue when the download works", async () => {
    expect(await retryFailedImages(pool)).toBe(1);
    const store = new MemoryImageStore();
    const fetcher = new ImageFetcher({
      userAgent: UA,
      fetch: async () => response(200, jpeg(), "image/jpeg"),
    });
    // Backoff: the attempt was just counted; move the timestamp as time would.
    await pool.query(
      "UPDATE kit_image SET last_attempt_at = now() - interval '1 hour' WHERE object_key IS NULL",
    );
    const outcome = await processImageBatch({ db: pool, fetcher, store, delayMs: 0 });
    expect(outcome).toMatchObject({ claimed: 1, stored: 1, failed: 0 });
    const open = await pool.query(
      "SELECT count(*)::int AS n FROM ingest_issue WHERE code = 'image_fetch_failed' AND resolved_at IS NULL",
    );
    expect(open.rows[0].n).toBe(0);
    const again = await processImageBatch({ db: pool, fetcher, store, delayMs: 0 });
    expect(again.claimed).toBe(0);
  });

  it("stops the batch on 429 and gives up after three attempts", async () => {
    await pool.query(
      "UPDATE kit_image SET object_key = NULL, sha256 = NULL, fetch_attempts = 0, last_attempt_at = NULL",
    );
    const fetcher = new ImageFetcher({
      userAgent: UA,
      fetch: async () => response(429, "", "text/html"),
    });
    const outcome = await processImageBatch({
      db: pool,
      fetcher,
      store: new MemoryImageStore(),
      delayMs: 0,
    });
    expect(outcome).toMatchObject({ claimed: 2, failed: 1, rateLimited: 1, stoppedEarly: true });
    await pool.query("UPDATE kit_image SET fetch_attempts = 3");
    expect(
      (await processImageBatch({ db: pool, fetcher, store: new MemoryImageStore(), delayMs: 0 }))
        .claimed,
    ).toBe(0);
  });
});

describe("local disk stores (dev/pilot fallback)", () => {
  it("keep the R2 key layout, never overwrite and refuse path escapes", async () => {
    const { mkdtemp, readFile } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { FsImageStore, FsRawStore } = await import("../src/file-store.js");
    const dir = await mkdtemp(join(tmpdir(), "ingest-store-"));
    const images = new FsImageStore(dir);
    const key = kitImageObjectKey("343176", "abc", "png");
    expect(await images.put(key, png(1, 1), "image/png")).toBe(true);
    expect(await images.put(key, png(2, 2), "image/png")).toBe(false);
    expect((await readFile(join(dir, key))).length).toBe(33);
    const raw = new FsRawStore(dir);
    await raw.put("raw/fka/x.html", "<html/>");
    expect(await raw.get("raw/fka/x.html")).toBe("<html/>");
    await expect(raw.put("../escape.html", "x")).rejects.toThrow();
  });
});
