import path from "node:path";
import { fileURLToPath } from "node:url";
import { catalogLabel, createDb, kitEmbedding, resetDatabase } from "@kit/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { type CatalogEmbedder, embedCatalog } from "../../src/catalog/catalog-embedding.js";
import { FIXTURE_KITS, type SeededCatalog, seedMatchingCatalog } from "./catalog-fixture.js";
import { hashingEmbedder } from "./hashing-embedder.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/db/migrations",
);
const DATABASE_URL = process.env.API_TEST_DATABASE_URL!;
const KIT_COUNT = FIXTURE_KITS.length;

describe("Embedding the catalog", () => {
  const { db, pool } = createDb(DATABASE_URL, { statementTimeoutMillis: 0 });
  let catalog: SeededCatalog;

  beforeEach(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    catalog = await seedMatchingCatalog(db);
  });

  afterAll(async () => {
    await pool.end();
  });

  const rows = () => db.select().from(kitEmbedding);

  it("embeds one text per kit from club names and aliases, season, kit type and manufacturer", async () => {
    const embedder = hashingEmbedder();
    const result = await embedCatalog(db, embedder, { batchSize: 3 });

    expect(result).toEqual({ embedded: KIT_COUNT, skipped: 0, removed: 0 });
    const stored = await rows();
    expect(stored).toHaveLength(KIT_COUNT);
    expect(new Set(stored.map((row) => row.kitId))).toEqual(new Set(Object.values(catalog.kitIds)));
    expect(stored.every((row) => row.model === "test/hashing" && row.modelVersion === "v1")).toBe(
      true,
    );
    const texts = embedder.calls.flat();
    expect(texts).toHaveLength(KIT_COUNT);
    const arsenal = texts.find((text) => text.includes("Arsenal FC"));
    expect(arsenal).toContain("Woolwich Arsenal");
    expect(arsenal).toContain("2023/24");
    expect(arsenal).toContain("home");
    expect(arsenal).toContain("Adidas");
    const bayern = texts.find((text) => text.includes("FC Bayern München"));
    expect(bayern).toContain("FC Bayern Munich");
  });

  it("embeds nothing again when no kit text changed", async () => {
    await embedCatalog(db, hashingEmbedder());
    const again = hashingEmbedder();

    const result = await embedCatalog(db, again);

    expect(result).toEqual({ embedded: 0, skipped: KIT_COUNT, removed: 0 });
    expect(again.calls).toEqual([]);
    expect(await rows()).toHaveLength(KIT_COUNT);
  });

  it("embeds a kit again when its text changed, and only that club's kits", async () => {
    await embedCatalog(db, hashingEmbedder());
    await db.insert(catalogLabel).values({
      entityType: "club",
      entityId: catalog.clubIds.agf!,
      locale: "en",
      kind: "alias",
      text: "Aarhus Gymnastikforening",
    });
    const again = hashingEmbedder();

    const result = await embedCatalog(db, again);

    expect(result).toEqual({ embedded: 1, skipped: KIT_COUNT - 1, removed: 0 });
    expect(again.calls.flat()).toHaveLength(1);
    expect(again.calls.flat()[0]).toContain("Aarhus Gymnastikforening");
  });

  it("keeps finished batches when a run stops halfway, and the next run finishes the rest", async () => {
    const real = hashingEmbedder();
    let batches = 0;
    const failsOnSecondBatch: CatalogEmbedder = {
      model: real.model,
      modelVersion: real.modelVersion,
      async embed(texts) {
        batches += 1;
        if (batches === 2) {
          throw new Error("provider went away");
        }
        return real.embed(texts);
      },
    };

    await expect(embedCatalog(db, failsOnSecondBatch, { batchSize: 3 })).rejects.toThrow(
      "provider went away",
    );
    expect(await rows()).toHaveLength(3);

    const resume = hashingEmbedder();
    const result = await embedCatalog(db, resume, { batchSize: 3 });
    expect(result).toEqual({ embedded: KIT_COUNT - 3, skipped: 3, removed: 0 });
    expect(await rows()).toHaveLength(KIT_COUNT);
  });

  it("embeds every kit with a new model and then removes the old model's rows", async () => {
    await embedCatalog(db, hashingEmbedder("test/old", "v1"));

    const result = await embedCatalog(db, hashingEmbedder("test/new", "v1"));

    expect(result).toEqual({ embedded: KIT_COUNT, skipped: 0, removed: KIT_COUNT });
    const stored = await rows();
    expect(stored).toHaveLength(KIT_COUNT);
    expect(stored.every((row) => row.model === "test/new")).toBe(true);
  });

  it("refuses vectors of the wrong length and stores nothing from that batch", async () => {
    const short: CatalogEmbedder = {
      model: "test/short",
      modelVersion: "v1",
      embed: async (texts) => texts.map(() => [1, 0, 0]),
    };

    await expect(embedCatalog(db, short)).rejects.toThrow(/768/);
    expect(
      await db.select().from(kitEmbedding).where(eq(kitEmbedding.model, "test/short")),
    ).toEqual([]);
  });

  it("refuses an answer with fewer vectors than texts, so no kit gets another kit's vector", async () => {
    const real = hashingEmbedder("test/dropping", "v1");
    const dropsOne: CatalogEmbedder = {
      model: real.model,
      modelVersion: real.modelVersion,
      embed: async (texts) => (await real.embed(texts)).slice(1),
    };

    await expect(embedCatalog(db, dropsOne)).rejects.toThrow(/vectors for/);
    expect(
      await db.select().from(kitEmbedding).where(eq(kitEmbedding.model, "test/dropping")),
    ).toEqual([]);
  });
});
