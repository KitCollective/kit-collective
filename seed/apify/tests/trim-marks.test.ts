import path from "node:path";
import { fileURLToPath } from "node:url";
import { catalogMark, createDb, resetDatabase } from "@kit/db";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatTrimMarksRow, type MarkObjectStore, trimExistingMarks } from "../src/trim-marks.js";
import { createR2MarkStore, parseTrimMarksArgs } from "../src/trim-marks-cli.js";
import { resolveSeedApifyTestDatabaseUrl } from "./test-database-url.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const TEST_DATABASE_URL = resolveSeedApifyTestDatabaseUrl();

function paddedMark(): Promise<Buffer> {
  return sharp({
    create: { width: 50, height: 40, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 1 } },
  })
    .extend({
      top: 30,
      bottom: 30,
      left: 20,
      right: 30,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}

function memoryStore(objects: Map<string, Uint8Array>) {
  const writes: string[] = [];
  const store: MarkObjectStore = {
    async getObject(key) {
      return objects.get(key);
    },
    async putObject(key, bytes) {
      writes.push(key);
      objects.set(key, bytes);
    },
  };
  return { store, writes };
}

describe("trim-marks over existing marks", () => {
  const { db, pool } = createDb(TEST_DATABASE_URL);
  let padded: Buffer;

  beforeAll(async () => {
    await resetDatabase(TEST_DATABASE_URL, migrationsFolder);
    padded = await paddedMark();
    await db.insert(catalogMark).values([
      { entityType: "club", entityId: crypto.randomUUID(), objectKey: "club/1/crest" },
      { entityType: "league", entityId: crypto.randomUUID(), objectKey: "league/gb1/badge" },
      // Two honours share one trophy image: it is one mark to trim.
      { entityType: "honour", entityId: crypto.randomUUID(), objectKey: "honour/erfolge/9" },
      { entityType: "honour", entityId: crypto.randomUUID(), objectKey: "honour/erfolge/9" },
    ]);
  });

  afterAll(async () => {
    await pool.end();
  });

  function objects() {
    return new Map<string, Uint8Array>([
      ["club/1/crest", new Uint8Array(padded)],
      ["honour/erfolge/9", new Uint8Array(padded)],
    ]);
  }

  it("dry-run reports what would change and writes nothing", async () => {
    const stored = objects();
    const { store, writes } = memoryStore(stored);
    const report = await trimExistingMarks({ db, store, write: false });

    expect(writes).toEqual([]);
    expect(Buffer.from(stored.get("club/1/crest")!).equals(padded)).toBe(true);
    expect(report.totals).toEqual({ marks: 3, trimmed: 2, skipped: { missing_object: 1 } });
    const lines = report.rows.map(formatTrimMarksRow);
    expect(
      lines.some((line) =>
        line.startsWith(
          `would_trim  club/1/crest [club] 100x100 -> 52x42 (${padded.byteLength} -> `,
        ),
      ),
    ).toBe(true);
    expect(lines).toContain("skipped     league/gb1/badge [league] ? reason=missing_object");
  });

  it("--write writes the trimmed bytes back once per mark", async () => {
    const stored = objects();
    const { store, writes } = memoryStore(stored);
    await trimExistingMarks({ db, store, write: true });

    expect(writes.sort()).toEqual(["club/1/crest", "honour/erfolge/9"]);
    const meta = await sharp(stored.get("club/1/crest")!).metadata();
    expect([meta.width, meta.height]).toEqual([52, 42]);

    const again = await trimExistingMarks({ db, store, write: true, entityTypes: ["club"] });
    expect(again.totals).toEqual({ marks: 1, trimmed: 0, skipped: { no_margin: 1 } });
  });
});

describe("trim-marks command line", () => {
  it("is a dry-run unless --write is given", () => {
    expect(parseTrimMarksArgs(["--database-url", "postgresql://x/kit_mirror"])).toEqual({
      write: false,
      databaseUrl: "postgresql://x/kit_mirror",
      entityTypes: undefined,
    });
    expect(
      parseTrimMarksArgs([
        "--database-url",
        "postgresql://x/y",
        "--type",
        "club,league",
        "--write",
      ]),
    ).toEqual({ write: true, databaseUrl: "postgresql://x/y", entityTypes: ["club", "league"] });
    expect(() => parseTrimMarksArgs([])).toThrow("--database-url is required");
    expect(() => parseTrimMarksArgs(["--database-url", "u", "--type", "kit"])).toThrow(
      "Unknown --type kit",
    );
  });

  it("refuses a bucket endpoint that is not Cloudflare R2", () => {
    const env = {
      R2_BUCKET: "kc-development",
      R2_ACCESS_KEY_ID: "id",
      R2_SECRET_ACCESS_KEY: "secret",
    };
    expect(() =>
      createR2MarkStore({ ...env, R2_ENDPOINT: "https://s3.eu-north-1.amazonaws.com" }),
    ).toThrow("Cloudflare R2");
    expect(
      createR2MarkStore({ ...env, R2_ENDPOINT: "https://abc.r2.cloudflarestorage.com" }).bucket,
    ).toBe("kc-development");
  });
});
