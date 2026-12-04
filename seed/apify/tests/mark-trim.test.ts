import path from "node:path";
import { fileURLToPath } from "node:url";
import { catalogMark, club, country, createDb, externalId, resetDatabase } from "@kit/db";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clubCrestCdnUrl, clubCrestObjectKey } from "../src/catalog-mark-cdn.js";
import { backfillCatalogMarks } from "../src/catalog-marks.js";
import type { CatalogMarksFetcher } from "../src/fetch/adapter.js";
import type { PortraitStore } from "../src/map/index.js";
import { trimMark } from "../src/mark-trim.js";
import { TM_SYSTEM } from "../src/types.js";
import { resolveSeedApifyTestDatabaseUrl } from "./test-database-url.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const TEST_DATABASE_URL = resolveSeedApifyTestDatabaseUrl();

const RED = { r: 200, g: 20, b: 20, alpha: 1 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** A 100×100 transparent canvas with a 50×40 mark at (20, 30): a mark with a wide margin. */
function paddedMark(): Promise<Buffer> {
  return sharp({ create: { width: 50, height: 40, channels: 4, background: RED } })
    .extend({ top: 30, bottom: 30, left: 20, right: 30, background: CLEAR })
    .png()
    .toBuffer();
}

function opaqueMark(): Promise<Buffer> {
  return sharp({ create: { width: 64, height: 64, channels: 3, background: RED } })
    .png()
    .toBuffer();
}

function emptyMark(): Promise<Buffer> {
  return sharp({ create: { width: 64, height: 64, channels: 4, background: CLEAR } })
    .png()
    .toBuffer();
}

async function sizeOf(bytes: Uint8Array) {
  const meta = await sharp(bytes).metadata();
  return { width: meta.width, height: meta.height, format: meta.format };
}

describe("catalog marks are trimmed when stored", () => {
  const { db, pool } = createDb(TEST_DATABASE_URL);
  const stored = new Map<string, Uint8Array>();
  const sources = new Map<string, Buffer>();

  beforeAll(async () => {
    await resetDatabase(TEST_DATABASE_URL, migrationsFolder);
    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    sources.set("1", await paddedMark());
    sources.set("2", await opaqueMark());
    sources.set("3", await emptyMark());
    for (const tmId of sources.keys()) {
      const [row] = await db.insert(club).values({ countryId: dk!.id }).returning({ id: club.id });
      await db
        .insert(externalId)
        .values({ entityType: "club", entityId: row!.id, system: TM_SYSTEM, value: tmId });
    }

    const fetcher: CatalogMarksFetcher = {
      async fetchCdnBytes(src) {
        const tmId = [...sources.keys()].find((id) => clubCrestCdnUrl(id) === src);
        return tmId ? new Uint8Array(sources.get(tmId)!) : undefined;
      },
      async fetchClubHonours() {
        return [];
      },
    };
    const store: PortraitStore = {
      async putObject(key, bytes) {
        stored.set(key, bytes);
      },
    };
    const summary = await backfillCatalogMarks({ db, fetcher, store, progress: () => {} });
    expect(summary.clubMarksCreated).toBe(3);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("stores a mark with a transparent margin trimmed to the mark plus 2% padding", async () => {
    const bytes = stored.get(clubCrestObjectKey("1"))!;
    // 50×40 mark, padding round(50 × 0.02) = 1 on every side.
    expect(await sizeOf(bytes)).toEqual({ width: 52, height: 42, format: "png" });
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    const alphaAt = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];
    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(1, 1)).toBe(255);
    expect(alphaAt(50, 40)).toBe(255);
    expect(alphaAt(51, 41)).toBe(0);
  });

  it("stores an opaque mark untouched", async () => {
    const bytes = stored.get(clubCrestObjectKey("2"))!;
    expect(Buffer.from(bytes).equals(sources.get("2")!)).toBe(true);
  });

  it("stores a fully transparent mark untouched", async () => {
    const bytes = stored.get(clubCrestObjectKey("3"))!;
    expect(Buffer.from(bytes).equals(sources.get("3")!)).toBe(true);
  });

  it("records every mark in catalog_mark", async () => {
    const rows = await db.select({ objectKey: catalogMark.objectKey }).from(catalogMark);
    expect(rows.map((row) => row.objectKey).sort()).toEqual(
      ["1", "2", "3"].map((id) => clubCrestObjectKey(id)),
    );
  });
});

describe("trimMark says why it skips a mark", () => {
  it("skips an image without alpha, one with nothing visible and one already trimmed", async () => {
    expect(await trimMark(await opaqueMark())).toMatchObject({
      kind: "skipped",
      reason: "no_alpha",
    });
    expect(await trimMark(await emptyMark())).toMatchObject({
      kind: "skipped",
      reason: "fully_transparent",
    });
    const once = await trimMark(await paddedMark());
    expect(once.kind).toBe("trimmed");
    if (once.kind === "trimmed") {
      expect(await trimMark(once.bytes)).toMatchObject({ kind: "skipped", reason: "no_margin" });
    }
  });

  it("skips bytes that are not an image", async () => {
    expect(await trimMark(new TextEncoder().encode("not an image"))).toEqual({
      kind: "skipped",
      reason: "unreadable",
    });
  });
});
