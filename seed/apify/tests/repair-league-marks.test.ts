import path from "node:path";
import { fileURLToPath } from "node:url";
import { catalogMark, country, createDb, externalId, league, resetDatabase } from "@kit/db";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { leagueBadgeCdnUrl } from "../src/catalog-mark-cdn.js";
import { formatLeagueMarkRepairRow, repairLeagueMarks } from "../src/repair-league-marks.js";
import { parseRepairLeagueMarksArgs } from "../src/repair-league-marks-cli.js";
import type { MarkObjectStore } from "../src/trim-marks.js";
import { TM_SYSTEM } from "../src/types.js";
import { resolveSeedApifyTestDatabaseUrl } from "./test-database-url.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const TEST_DATABASE_URL = resolveSeedApifyTestDatabaseUrl();

function opaque(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 9, g: 9, b: 9 } } })
    .png()
    .toBuffer();
}

describe("repair of league marks an honour overwrote", () => {
  const { db, pool } = createDb(TEST_DATABASE_URL);
  let tiny: Buffer;
  let header: Buffer;

  beforeAll(async () => {
    await resetDatabase(TEST_DATABASE_URL, migrationsFolder);
    tiny = await opaque(17, 17);
    header = await opaque(139, 181);
    const [de] = await db.insert(country).values({ iso3166: "DE" }).returning({ id: country.id });
    for (const code of ["L1", "BE1"]) {
      const [row] = await db
        .insert(league)
        .values({ countryId: de!.id })
        .returning({ id: league.id });
      await db
        .insert(externalId)
        .values({ entityType: "league", entityId: row!.id, system: TM_SYSTEM, value: code });
      await db.insert(catalogMark).values({
        entityType: "league",
        entityId: row!.id,
        objectKey: `league/${code.toLowerCase()}/badge`,
      });
    }
    // An honour written before honour marks had keys of their own shares Bundesliga's key.
    await db.insert(catalogMark).values({
      entityType: "honour",
      entityId: crypto.randomUUID(),
      objectKey: "league/l1/badge",
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  function setup() {
    const objects = new Map<string, Uint8Array>([
      ["league/l1/badge", new Uint8Array(tiny)],
      ["league/be1/badge", new Uint8Array(header)],
    ]);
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
    const fetched: string[] = [];
    const fetchCdnBytes = async (src: string) => {
      fetched.push(src);
      return src === leagueBadgeCdnUrl("L1") ? new Uint8Array(header) : undefined;
    };
    return { objects, writes, store, fetched, fetchCdnBytes };
  }

  it("dry-run lists only the league that shares its key with an honour and writes nothing", async () => {
    const { writes, store, fetched, fetchCdnBytes } = setup();
    const report = await repairLeagueMarks({ db, store, fetchCdnBytes, write: false });

    expect(writes).toEqual([]);
    expect(fetched).toEqual([leagueBadgeCdnUrl("L1")]);
    expect(report.rows.map(formatLeagueMarkRepairRow)).toEqual([
      `would_repair L1    league/l1/badge 17x17 -> 139x181 (${tiny.byteLength} -> ${header.byteLength} bytes)`,
    ]);
  });

  it("writes only with a backup, and backs up the original before replacing it", async () => {
    const { objects, store, fetchCdnBytes } = setup();
    await expect(repairLeagueMarks({ db, store, fetchCdnBytes, write: true })).rejects.toThrow(
      /backup/,
    );

    const backups = new Map<string, Uint8Array>();
    const report = await repairLeagueMarks({
      db,
      store,
      fetchCdnBytes,
      write: true,
      backupOriginal: async (key, bytes) => {
        backups.set(key, bytes);
      },
    });

    expect(report.rows.map((row) => row.status)).toEqual(["repaired"]);
    expect(Buffer.from(backups.get("league/l1/badge")!).equals(tiny)).toBe(true);
    expect((await sharp(objects.get("league/l1/badge")!).metadata()).height).toBe(181);
  });

  it("refuses --write without --backup-dir", () => {
    expect(() =>
      parseRepairLeagueMarksArgs(["--database-url", "postgresql://x/y", "--write"]),
    ).toThrow(/--backup-dir/);
    expect(parseRepairLeagueMarksArgs(["--database-url", "postgresql://x/y"])).toEqual({
      databaseUrl: "postgresql://x/y",
      write: false,
      backupDir: undefined,
    });
  });
});
