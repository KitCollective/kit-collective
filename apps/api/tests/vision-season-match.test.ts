import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  catalogLabel,
  country,
  createDb,
  type Db,
  kit,
  manufacturer,
  nationalTeam,
  resetDatabase,
  season,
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

const COLLECTOR_ID = "7c1f6a52-0f7e-4d3c-9d0a-3b6a2d1e9f10";

const PHOTOS = [{ role: "front", bytes: new Uint8Array(64).fill(1) }];

type ModelAnswer = {
  clubHint?: string;
  seasonHint?: string;
  kitType?: KitType;
  manufacturerHint?: string;
  sponsorHint?: string;
  colorHint?: string;
  confidence?: { club: number; season: number; kitType: number; overall: number };
  matches?: Array<{ n: number; confidence: number }>;
};

/** What the model read on 2026-12-02: right side, wrong season and wrong kit type. */
const FIRST_LOOK: ModelAnswer = {
  clubHint: "Germany",
  seasonHint: "2011/12",
  kitType: "home",
  manufacturerHint: "Adidas",
  colorHint: "black and red striped",
  confidence: { club: 1, season: 0.7, kitType: 1, overall: 0.85 },
};

type KitSpec = {
  year: string;
  type: KitType;
  colorNames: string;
  design: string;
  sponsor?: string;
};

const GERMANY: KitSpec[] = [
  { year: "2010", type: "away", colorNames: "Black / Gold / Red", design: "Plain" },
  { year: "2012", type: "home", colorNames: "White / Black / Red", design: "Pinstripes" },
  { year: "2012", type: "away", colorNames: "Green / White", design: "Plain" },
  { year: "2014", type: "home", colorNames: "White / Red / Black", design: "Chevron" },
  { year: "2014", type: "away", colorNames: "Black / Red / Silver", design: "Hoops" },
];

type ModelRequest = { messages: Array<{ content: string | Array<{ text?: string }> }> };

function userText(body: ModelRequest): string {
  const content = body.messages.at(-1)?.content;
  return Array.isArray(content) ? content.map((part) => part.text ?? "").join("\n") : "";
}

/** The number the catalog-match prompt gave the kit whose line has both facts. */
function lineNumber(prompt: string, year: string, type: KitType): number {
  const line = prompt
    .split("\n")
    .find((row) => row.includes(`season ${year},`) && row.includes(`type ${type},`));
  return Number.parseInt(line ?? "", 10);
}

/**
 * Stands in for OpenRouter. The first request is the plain identity look; every
 * later one is answered by `match`, which sees the prompt the adapter wrote.
 */
function stubModel(first: ModelAnswer, match?: (prompt: string) => ModelAnswer | null) {
  const prompts: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    prompts.push(userText(JSON.parse(init.body)));
    const answer = prompts.length === 1 ? first : (match?.(prompts.at(-1) ?? "") ?? null);
    if (!answer) {
      return new Response("upstream error", { status: 502 });
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }),
    );
  });
  return prompts;
}

describe("Vision season match against the catalog", () => {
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

  /** The job a collector's app reads, after the adapter has run for these photos. */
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

  it("offers the 2014 away kit's season and returns away for the Germany upload", async () => {
    const germany = await insertNationalTeam("Germany", GERMANY);
    stubModel(FIRST_LOOK, (prompt) => ({
      matches: [
        { n: lineNumber(prompt, "2014", "away"), confidence: 0.7 },
        { n: lineNumber(prompt, "2010", "away"), confidence: 0.4 },
      ],
    }));

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.nationalTeamId).toBe(germany.nationalTeamId);
    expect(job?.suggestions?.type).toBe("away");
    expect(job?.fieldPreselect?.type).toBe(true);
    expect(job?.suggestions?.seasonId).toBeUndefined();
    expect(job?.suggestions?.seasonSuggestions).toEqual([
      { seasonId: germany.seasonIds.get("2014"), label: "2014" },
      { seasonId: germany.seasonIds.get("2010"), label: "2010" },
    ]);
  });

  it("pre-selects season and kit when both looks name the same season", async () => {
    const germany = await insertNationalTeam("Germany", GERMANY);
    stubModel({ ...FIRST_LOOK, seasonHint: "2014" }, (prompt) => ({
      matches: [
        { n: lineNumber(prompt, "2014", "away"), confidence: 0.95 },
        { n: lineNumber(prompt, "2010", "away"), confidence: 0.2 },
      ],
    }));

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonId).toBe(germany.seasonIds.get("2014"));
    expect(job?.suggestions?.seasonLabel).toBe("2014");
    expect(job?.suggestions?.catalogKitId).toBe(germany.kitId("2014", "away"));
    expect(job?.fieldPreselect?.season).toBe(true);
    expect(job?.suggestions?.seasonSuggestions).toBeUndefined();
  });

  it("asks the collector when only the catalog look is sure of the season", async () => {
    const germany = await insertNationalTeam("Germany", GERMANY);
    stubModel(FIRST_LOOK, (prompt) => ({
      matches: [{ n: lineNumber(prompt, "2014", "away"), confidence: 0.95 }],
    }));

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonId).toBeUndefined();
    expect(job?.suggestions?.seasonSuggestions).toEqual([
      { seasonId: germany.seasonIds.get("2014"), label: "2014" },
    ]);
  });

  it("keeps the first look's season when the catalog look rates it high among others", async () => {
    const germany = await insertNationalTeam("Germany", GERMANY);
    stubModel({ ...FIRST_LOOK, seasonHint: "2014" }, (prompt) => ({
      matches: [
        { n: lineNumber(prompt, "2010", "away"), confidence: 0.95 },
        { n: lineNumber(prompt, "2014", "away"), confidence: 0.95 },
      ],
    }));

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonId).toBe(germany.seasonIds.get("2014"));
    expect(job?.fieldPreselect?.season).toBe(true);
    expect(job?.suggestions?.type).toBe("away");
  });

  it("does not pre-select the first look's season when the catalog look rejects it", async () => {
    const germany = await insertNationalTeam("Germany", GERMANY);
    stubModel({ ...FIRST_LOOK, seasonHint: "2012" }, (prompt) => ({
      matches: [{ n: lineNumber(prompt, "2014", "away"), confidence: 0.8 }],
    }));

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonId).toBeUndefined();
    expect(job?.suggestions?.seasonSuggestions?.map((row) => row.seasonId)).toEqual([
      germany.seasonIds.get("2014"),
      germany.seasonIds.get("2012"),
    ]);
  });

  it("keeps the first look when the catalog has no kit near the year it read", async () => {
    await insertNationalTeam("Germany", GERMANY);
    const prompts = stubModel({ ...FIRST_LOOK, seasonHint: "1990" });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(prompts.some((prompt) => prompt.includes("kits in the catalog"))).toBe(false);
    expect(job?.suggestions?.type).toBe("home");
    expect(job?.suggestions?.seasonSuggestions).toBeUndefined();
  });

  it("offers at most three seasons, each once, and drops numbers the list never had", async () => {
    const germany = await insertNationalTeam("Germany", GERMANY);
    stubModel(FIRST_LOOK, (prompt) => ({
      matches: [
        { n: 99, confidence: 0.9 },
        { n: lineNumber(prompt, "2014", "away"), confidence: 0.6 },
        { n: lineNumber(prompt, "2014", "home"), confidence: 0.5 },
        { n: lineNumber(prompt, "2010", "away"), confidence: 0.4 },
        { n: lineNumber(prompt, "2012", "away"), confidence: 0.3 },
      ],
    }));

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.seasonSuggestions?.map((row) => row.label)).toEqual([
      "2014",
      "2010",
      "2012",
    ]);
    expect(job?.suggestions?.seasonSuggestions?.[0]?.seasonId).toBe(germany.seasonIds.get("2014"));
  });

  it("keeps the first look and offers its season only when a kit exists, if the match fails", async () => {
    const germany = await insertNationalTeam("Germany", GERMANY);
    stubModel({
      ...FIRST_LOOK,
      seasonHint: "2012",
      confidence: { club: 1, season: 0.6, kitType: 1, overall: 0.85 },
    });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.suggestions?.nationalTeamId).toBe(germany.nationalTeamId);
    expect(job?.suggestions?.type).toBe("home");
    expect(job?.suggestions?.seasonSuggestions).toEqual([
      { seasonId: germany.seasonIds.get("2012"), label: "2012" },
    ]);
  });

  it("offers nothing when the match fails and the first look has no season with a kit", async () => {
    await insertNationalTeam("Germany", GERMANY);
    stubModel(FIRST_LOOK);

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(job?.status).toBe("ready");
    expect(job?.suggestions?.seasonId).toBeUndefined();
    expect(job?.suggestions?.seasonSuggestions).toBeUndefined();
  });

  it("does not let sponsor kits from another era overwrite the first look", async () => {
    await insertNationalTeam("Germany", [
      { year: "2024", type: "third", colorNames: "Blue", design: "Plain", sponsor: "Telekom" },
      { year: "2026", type: "home", colorNames: "White", design: "Plain", sponsor: "Telekom" },
    ]);
    const prompts = stubModel({ ...FIRST_LOOK, kitType: "away", sponsorHint: "Telekom" });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(prompts).toHaveLength(1);
    expect(job?.suggestions?.type).toBe("away");
  });

  it("does not ask again when manufacturer and sponsor already name one kit", async () => {
    await insertNationalTeam("Germany", [
      {
        year: "2014",
        type: "away",
        colorNames: "Black / Red",
        design: "Hoops",
        sponsor: "Telekom",
      },
      { year: "2012", type: "home", colorNames: "White", design: "Plain" },
    ]);
    const prompts = stubModel({ ...FIRST_LOOK, sponsorHint: "Telekom" });

    const job = await identityJob(new GeminiVisionAdapter(db));

    expect(prompts).toHaveLength(1);
    expect(job?.suggestions?.seasonLabel).toBe("2014");
    expect(job?.suggestions?.type).toBe("away");
  });

  async function insertNationalTeam(label: string, specs: KitSpec[]) {
    const [insertedCountry] = await db
      .insert(country)
      .values({ iso3166: "DE" })
      .returning({ id: country.id });
    const [team] = await db
      .insert(nationalTeam)
      .values({ countryId: insertedCountry!.id, gender: "men" })
      .returning({ id: nationalTeam.id });
    const [maker] = await db.insert(manufacturer).values({}).returning({ id: manufacturer.id });
    await db.insert(catalogLabel).values([
      {
        entityType: "national_team",
        entityId: team!.id,
        locale: "en",
        kind: "label",
        text: label,
        source: "seed",
      },
      {
        entityType: "manufacturer",
        entityId: maker!.id,
        locale: "mul",
        kind: "label",
        text: "adidas",
        source: "seed",
      },
    ]);

    const seasonIds = new Map<string, string>();
    const kitIds = new Map<string, string>();
    for (const spec of specs) {
      let seasonId = seasonIds.get(spec.year);
      if (!seasonId) {
        const [inserted] = await db
          .insert(season)
          .values({
            label: spec.year,
            startsOn: `${spec.year}-01-01`,
            endsOn: `${spec.year}-12-31`,
            calendarKind: "calendar",
          })
          .returning({ id: season.id });
        seasonId = inserted!.id;
        seasonIds.set(spec.year, seasonId);
      }
      const [inserted] = await db
        .insert(kit)
        .values({
          nationalTeamId: team!.id,
          seasonId,
          type: spec.type,
          manufacturerId: maker!.id,
          sponsorName: spec.sponsor ?? null,
          colorNames: spec.colorNames,
          design: spec.design,
        })
        .returning({ id: kit.id });
      kitIds.set(`${spec.year}:${spec.type}`, inserted!.id);
    }

    return {
      nationalTeamId: team!.id,
      seasonIds,
      kitId: (year: string, type: KitType) => kitIds.get(`${year}:${type}`),
    };
  }
});
