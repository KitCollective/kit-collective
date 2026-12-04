import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  catalogMark,
  club,
  country,
  createDb,
  externalId,
  honour,
  league,
  resetDatabase,
} from "@kit/db";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { leagueBadgeCdnUrl, leagueBadgeObjectKey } from "../src/catalog-mark-cdn.js";
import { backfillCatalogMarks } from "../src/catalog-marks.js";
import type { CatalogMarksFetcher } from "../src/fetch/adapter.js";
import type { PortraitStore } from "../src/map/index.js";
import { TM_SYSTEM } from "../src/types.js";
import { resolveSeedApifyTestDatabaseUrl } from "./test-database-url.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const TEST_DATABASE_URL = resolveSeedApifyTestDatabaseUrl();

/** Transfermarkt shows a competition's tiny 17×17 logo next to a title the club won. */
const TINY_LOGO_SRC = "https://img.a.transfermarkt.technology/logo/tiny/l1.png?lm=1";

function opaque(size: number): Promise<Buffer> {
  return sharp({
    create: { width: size, height: size, channels: 3, background: { r: 9, g: 9, b: 9 } },
  })
    .png()
    .toBuffer();
}

async function widthOf(bytes: Uint8Array | undefined): Promise<number | undefined> {
  return bytes ? (await sharp(bytes).metadata()).width : undefined;
}

describe("an honour mark never replaces the league mark it shares a logo with", () => {
  const { db, pool } = createDb(TEST_DATABASE_URL);
  const stored = new Map<string, Uint8Array>();
  let leagueId: string;
  let honourId: string;

  beforeAll(async () => {
    await resetDatabase(TEST_DATABASE_URL, migrationsFolder);
    const [de] = await db.insert(country).values({ iso3166: "DE" }).returning({ id: country.id });
    const [bundesliga] = await db
      .insert(league)
      .values({ countryId: de!.id })
      .returning({ id: league.id });
    leagueId = bundesliga!.id;
    await db
      .insert(externalId)
      .values({ entityType: "league", entityId: leagueId, system: TM_SYSTEM, value: "L1" });
    const [bayern] = await db.insert(club).values({ countryId: de!.id }).returning({ id: club.id });
    await db
      .insert(externalId)
      .values({ entityType: "club", entityId: bayern!.id, system: TM_SYSTEM, value: "27" });
    const [title] = await db
      .insert(honour)
      .values({
        subjectType: "club",
        subjectId: bayern!.id,
        seasonLabel: "23/24",
        title: "German Champion",
      })
      .returning({ id: honour.id });
    honourId = title!.id;

    const header = await opaque(181);
    const tiny = await opaque(17);
    const fetcher: CatalogMarksFetcher = {
      async fetchCdnBytes(src) {
        if (src === leagueBadgeCdnUrl("L1")) return new Uint8Array(header);
        if (src === TINY_LOGO_SRC) return new Uint8Array(tiny);
        return undefined;
      },
      async fetchClubHonours() {
        return [{ seasonLabel: "23/24", title: "German Champion", imageSrc: TINY_LOGO_SRC }];
      },
    };
    const store: PortraitStore = {
      async putObject(key, bytes) {
        stored.set(key, bytes);
      },
    };
    const summary = await backfillCatalogMarks({ db, fetcher, store, progress: () => {} });
    expect(summary).toMatchObject({ honourMarksCreated: 1, leagueMarksCreated: 1 });
  });

  afterAll(async () => {
    await pool.end();
  });

  it("keeps the league's header logo at the league key", async () => {
    expect(await widthOf(stored.get(leagueBadgeObjectKey("L1")))).toBe(181);
  });

  it("stores the honour's tiny logo at a key of its own", async () => {
    const [leagueMark] = await db
      .select({ objectKey: catalogMark.objectKey })
      .from(catalogMark)
      .where(eq(catalogMark.entityId, leagueId));
    const [honourMark] = await db
      .select({ objectKey: catalogMark.objectKey })
      .from(catalogMark)
      .where(eq(catalogMark.entityId, honourId));
    expect(leagueMark?.objectKey).toBe(leagueBadgeObjectKey("L1"));
    expect(honourMark?.objectKey).not.toBe(leagueMark?.objectKey);
    expect(await widthOf(stored.get(honourMark!.objectKey))).toBe(17);
  });
});
