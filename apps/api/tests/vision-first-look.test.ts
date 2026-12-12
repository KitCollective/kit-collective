import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  catalogLabel,
  club,
  country,
  createDb,
  type Db,
  kit,
  manufacturer,
  player,
  playerClubSeason,
  resetDatabase,
  season,
  teamSeason,
  user,
} from "@kit/db";
import type { KitType } from "@kit/domain";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SortingNoticeService } from "../dist/notify/push/sorting-notice.service.js";
import type { VisionAdapter } from "../dist/vision/vision.adapter.js";
import { VisionService } from "../dist/vision/vision.service.js";
import { GeminiVisionAdapter } from "../src/vision/gemini-vision.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

// `tests/setup.ts` refuses anything but a local, resettable test database.
const DATABASE_URL = process.env.API_TEST_DATABASE_URL ?? "";

const COLLECTOR_ID = "7c1f6a52-0f7e-4d3c-9d0a-3b6a2d1e9f11";

const PHOTOS = [{ role: "front", bytes: new Uint8Array(64).fill(1) }];

type ModelAnswer = {
  clubHint?: string;
  seasonHint?: string;
  kitType?: KitType;
  manufacturerHint?: string;
  sponsorHint?: string;
  playerHint?: string;
  playerNumberHint?: string;
  confidence?: { club: number; season: number; kitType: number; player?: number; overall: number };
  matches?: Array<{ n: number; confidence: number }>;
};

function sure(season_: number, kitType = 0.95) {
  return { club: 0.99, season: season_, kitType, player: 0.99, overall: 0.95 };
}

/**
 * Stands in for OpenRouter. The first request is the plain identity look; every
 * later one gets `later`, the answer that used to overwrite it.
 */
function stubModel(first: ModelAnswer, later: ModelAnswer) {
  const calls = { count: 0 };
  vi.stubGlobal("fetch", async () => {
    calls.count += 1;
    const answer = calls.count === 1 ? first : later;
    return new Response(
      JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }),
    );
  });
  return calls;
}

type ClubSpec = {
  name: string;
  maker: string;
  /** Season labels the club has a `team_season` row for. */
  teamSeasons: string[];
  kits: Array<{ season: string; type: KitType; sponsor: string }>;
  player?: { name: string; number: number; seasons: string[] };
};

describe("Vision keeps a confident first look the catalog does not cover", () => {
  const originalEnv = { ...process.env };
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(() => {
    const created = createDb(DATABASE_URL);
    db = created.db;
    close = () => created.pool.end();
  });

  afterAll(async () => {
    await close();
  });

  beforeEach(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    process.env.OPENROUTER_VISION_API_KEY = "sk-or-vision-test";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  async function identityJob(adapter: VisionAdapter) {
    await db
      .insert(user)
      .values({ id: COLLECTOR_ID, email: "c@example.com", handle: "c", passwordHash: "x" });
    // SAFETY: only grouping jobs send a sorting notice, and this runs an identity job.
    const service = new VisionService(db, adapter, {} as SortingNoticeService);
    const jobId = await service.createJob(COLLECTOR_ID);
    await service.processJob(
      await service.storePhotos({
        jobId,
        userId: COLLECTOR_ID,
        kind: "identity",
        identityPhotos: PHOTOS,
      }),
    );
    return service.getJob(COLLECTOR_ID, jobId);
  }

  const ARSENAL: ClubSpec = {
    name: "Arsenal",
    maker: "Adidas",
    teamSeasons: ["2008/09", "2010/11", "2011/12", "2025/26"],
    kits: [{ season: "2025/26", type: "home", sponsor: "Fly Emirates" }],
    player: { name: "Bendtner", number: 26, seasons: ["2010/11", "2011/12"] },
  };

  const ARSENAL_FIRST: ModelAnswer = {
    clubHint: "Arsenal",
    seasonHint: "2008/09",
    kitType: "home",
    manufacturerHint: "Nike",
    sponsorHint: "Fly Emirates",
    playerHint: "Bendtner",
    playerNumberHint: "26",
    confidence: sure(0.95),
  };

  it("keeps the season it read when the player's career data starts later", async () => {
    const arsenal = await insertClub(ARSENAL);
    stubModel(ARSENAL_FIRST, { seasonHint: "2010/11", kitType: "home" });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonId).toBe(arsenal.seasonId("2008/09"));
    expect(job?.fieldPreselect?.season).toBe(true);
    expect(job?.suggestions?.type).toBe("home");
  });

  it("only offers the career seasons when the season it read has no catalog row", async () => {
    const arsenal = await insertClub({ ...ARSENAL, teamSeasons: ["2010/11", "2011/12"] });
    stubModel(ARSENAL_FIRST, { seasonHint: "2010/11", kitType: "home" });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.clubId).toBe(arsenal.clubId);
    expect(job?.suggestions?.seasonId).toBeUndefined();
    expect(job?.suggestions?.seasonSuggestions).toEqual([
      { seasonId: arsenal.seasonId("2010/11"), label: "2010/11" },
      { seasonId: arsenal.seasonId("2011/12"), label: "2011/12" },
    ]);
  });

  it("takes the season it read from the player's career when the club has no row for it", async () => {
    const city = await insertClub({
      name: "Manchester City",
      maker: "Puma",
      teamSeasons: ["2025/26"],
      kits: [{ season: "2025/26", type: "home", sponsor: "Etihad Airways" }],
      player: { name: "Haaland", number: 9, seasons: ["2022/23", "2023/24"] },
    });
    stubModel(
      {
        clubHint: "Manchester City",
        seasonHint: "2022/23",
        kitType: "home",
        playerHint: "Haaland",
        playerNumberHint: "9",
        confidence: sure(0.95),
      },
      { seasonHint: "2023/24" },
    );

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonId).toBe(city.seasonId("2022/23"));
    expect(job?.fieldPreselect?.season).toBe(true);
  });

  const MILAN: ClubSpec = {
    name: "Milan",
    maker: "Puma",
    teamSeasons: ["2023/24", "2025/26"],
    kits: [{ season: "2025/26", type: "fourth", sponsor: "Emirates Fly Better" }],
  };

  const MILAN_FIRST: ModelAnswer = {
    clubHint: "Milan",
    seasonHint: "2023/24",
    kitType: "third",
    manufacturerHint: "Puma",
    sponsorHint: "Emirates Fly Better",
    confidence: sure(0.85, 0.9),
  };

  it("does not lock a same-sponsor kit from another era over the season and type it read", async () => {
    const milan = await insertClub(MILAN);
    stubModel(MILAN_FIRST, {});

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.clubId).toBe(milan.clubId);
    expect(job?.suggestions?.seasonId).toBe(milan.seasonId("2023/24"));
    expect(job?.fieldPreselect?.season).toBe(true);
    expect(job?.suggestions?.type).toBe("third");
    expect(job?.suggestions?.catalogKitId).toBeUndefined();
  });

  it("offers the other era's season when the season it read has no catalog row", async () => {
    const milan = await insertClub({ ...MILAN, teamSeasons: ["2025/26"] });
    stubModel(MILAN_FIRST, {});

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonId).toBeUndefined();
    expect(job?.suggestions?.type).toBe("third");
    expect(job?.suggestions?.seasonSuggestions).toEqual([
      { seasonId: milan.seasonId("2025/26"), label: "2025/26" },
    ]);
  });

  it("does not ask the sponsor's kits from later seasons about an away shirt it read", async () => {
    const juventus = await insertClub({
      name: "Juventus",
      maker: "Adidas",
      teamSeasons: ["2023/24", "2025/26", "2026/27"],
      kits: [
        { season: "2025/26", type: "home", sponsor: "Jeep" },
        { season: "2025/26", type: "away", sponsor: "Jeep" },
        { season: "2026/27", type: "away", sponsor: "Jeep" },
      ],
    });
    const calls = stubModel(
      {
        clubHint: "Juventus",
        seasonHint: "2023/24",
        kitType: "away",
        manufacturerHint: "Adidas",
        sponsorHint: "Jeep",
        confidence: sure(0.95),
      },
      { seasonHint: "2025/26", kitType: "home" },
    );

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(calls.count).toBe(1);
    expect(job?.suggestions?.type).toBe("away");
    expect(job?.suggestions?.seasonId).toBe(juventus.seasonId("2023/24"));
  });

  const CITY_THIRD: ModelAnswer = {
    clubHint: "Manchester City",
    seasonHint: "2023/24",
    kitType: "third",
    manufacturerHint: "Puma",
    sponsorHint: "Etihad Airways",
    confidence: sure(0.95),
  };

  it("does not let kits two seasons later turn a third shirt into a goalkeeper shirt", async () => {
    const city = await insertClub({
      name: "Manchester City",
      maker: "Puma",
      teamSeasons: ["2023/24", "2025/26"],
      kits: [
        { season: "2025/26", type: "gk", sponsor: "Etihad Airways" },
        { season: "2025/26", type: "home", sponsor: "Etihad Airways" },
      ],
    });
    const calls = stubModel(CITY_THIRD, { matches: [{ n: 1, confidence: 0.9 }] });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(calls.count).toBe(1);
    expect(job?.suggestions?.type).toBe("third");
    expect(job?.fieldPreselect?.type).toBe(true);
    expect(job?.suggestions?.seasonId).toBe(city.seasonId("2023/24"));
  });

  it("keeps a kit type the season's own catalog kits do not have", async () => {
    const city = await insertClub({
      name: "Manchester City",
      maker: "Puma",
      teamSeasons: ["2023/24"],
      kits: [{ season: "2023/24", type: "home", sponsor: "Etihad Airways" }],
    });
    stubModel({ ...CITY_THIRD, sponsorHint: undefined }, { matches: [{ n: 1, confidence: 0.9 }] });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.type).toBe("third");
    expect(job?.suggestions?.seasonId).toBe(city.seasonId("2023/24"));
    expect(job?.suggestions?.catalogKitId).toBeUndefined();
  });

  async function insertClub(spec: ClubSpec) {
    const [insertedCountry] = await db
      .insert(country)
      .values({ iso3166: "GB" })
      .returning({ id: country.id });
    const [team] = await db
      .insert(club)
      .values({ countryId: insertedCountry!.id, kind: "club" })
      .returning({ id: club.id });
    const [maker] = await db.insert(manufacturer).values({}).returning({ id: manufacturer.id });
    const seeded = { locale: "en" as const, kind: "label" as const, source: "seed" as const };
    await db.insert(catalogLabel).values([
      { ...seeded, entityType: "club", entityId: team!.id, text: spec.name },
      { ...seeded, entityType: "manufacturer", entityId: maker!.id, text: spec.maker },
    ]);

    const seasonIds = new Map<string, string>();
    async function ensureSeason(label: string): Promise<string> {
      const known = seasonIds.get(label);
      if (known) {
        return known;
      }
      const start = Number(label.slice(0, 4));
      const [inserted] = await db
        .insert(season)
        .values({
          label,
          startsOn: `${start}-07-01`,
          endsOn: `${start + 1}-06-30`,
          calendarKind: "split_year",
        })
        .returning({ id: season.id });
      seasonIds.set(label, inserted!.id);
      return inserted!.id;
    }

    for (const label of spec.teamSeasons) {
      await db.insert(teamSeason).values({ clubId: team!.id, seasonId: await ensureSeason(label) });
    }
    for (const row of spec.kits) {
      await db.insert(kit).values({
        clubId: team!.id,
        seasonId: await ensureSeason(row.season),
        type: row.type,
        manufacturerId: maker!.id,
        sponsorName: row.sponsor,
      });
    }
    if (spec.player) {
      const [inserted] = await db.insert(player).values({}).returning({ id: player.id });
      await db.insert(catalogLabel).values({
        ...seeded,
        entityType: "player",
        entityId: inserted!.id,
        text: spec.player.name,
      });
      for (const label of spec.player.seasons) {
        await db.insert(playerClubSeason).values({
          playerId: inserted!.id,
          clubId: team!.id,
          seasonId: await ensureSeason(label),
          squadNumber: spec.player.number,
        });
      }
    }

    return { clubId: team!.id, seasonId: (label: string) => seasonIds.get(label) };
  }
});
