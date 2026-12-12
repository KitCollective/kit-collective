import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, resetDatabase } from "@kit/db";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { embedCatalog } from "../../src/catalog/catalog-embedding.js";
import { nearestKitsQuery, searchCatalogKits } from "../../src/catalog/catalog-kit-search.js";
import type { VisionReadText } from "../../src/catalog/vision-read-text.js";
import { type SeededCatalog, seedMatchingCatalog } from "./catalog-fixture.js";
import { hashingEmbedder } from "./hashing-embedder.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/db/migrations",
);
const DATABASE_URL = process.env.API_TEST_DATABASE_URL!;
// The fake's own threshold: its near misses score 0.63 and up, an unrelated read about 0.5, because
// the layout words are shared. A real model's threshold comes from the bake-off.
const MIN_SCORE = 0.6;

describe("Searching the catalog by Vision's read text", () => {
  const { db, pool } = createDb(DATABASE_URL, { statementTimeoutMillis: 0 });
  const embedder = hashingEmbedder();
  let catalog: SeededCatalog;

  beforeAll(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    catalog = await seedMatchingCatalog(db);
    await embedCatalog(db, embedder);
  });

  afterAll(async () => {
    await pool.end();
  });

  const top3 = async (read: VisionReadText) =>
    (await searchCatalogKits(db, embedder, read, { minScore: MIN_SCORE, limit: 3 })).map(
      (match) => match.kitId,
    );

  it.each([
    [
      "an old club name",
      { clubHint: "Woolwich Arsenal", seasonHint: "2023/24", kitType: "home" },
      "ars-home-23",
    ],
    [
      "a spelling variant",
      { clubHint: "Brondby", seasonHint: "2024/25", kitType: "home", manufacturerHint: "Hummel" },
      "bif-home-24",
    ],
    [
      "a translation",
      { clubHint: "FC Bayern Munich", seasonHint: "2023/24", kitType: "home" },
      "fcb-home-23",
    ],
    [
      "an English club name of a Danish club",
      { clubHint: "FC Copenhagen", seasonHint: "2024/25", kitType: "away" },
      "fck-away-24",
    ],
  ] as const)("finds the kit from %s in the top 3", async (_name, read, expected) => {
    expect(await top3(read)).toContain(catalog.kitIds[expected]);
  });

  it("ranks the closest kit first, best score first", async () => {
    const matches = await searchCatalogKits(
      db,
      embedder,
      {
        clubHint: "Brøndby IF",
        clubHintAlts: ["BIF"],
        seasonHint: "2023/24",
        kitType: "away",
        manufacturerHint: "Hummel",
      },
      { minScore: MIN_SCORE, limit: 3 },
    );

    expect(matches[0]!.kitId).toBe(catalog.kitIds["bif-away-23"]);
    const scores = matches.map((match) => match.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]!).toBeGreaterThan(0.9);
  });

  it("suggests nothing below the score threshold", async () => {
    expect(
      await top3({
        clubHint: "Boca Juniors",
        seasonHint: "1998",
        kitType: "gk",
        manufacturerHint: "Nike",
      }),
    ).toEqual([]);
  });

  it("only compares vectors of the same model and version", async () => {
    const other = hashingEmbedder("test/other", "v1");
    const read = { clubHint: "Arsenal FC", seasonHint: "2023/24", kitType: "home" } as const;
    expect(await top3(read)).toContain(catalog.kitIds["ars-home-23"]);
    expect(await searchCatalogKits(db, other, read, { minScore: MIN_SCORE })).toEqual([]);
  });

  it("can use the HNSW index for the nearest-kit query it runs", async () => {
    const [probe] = await embedder.embed(["team: Arsenal FC; season: 2023/24; type: home"]);
    const { sql: text, params } = new PgDialect().sqlToQuery(nearestKitsQuery(embedder, probe!, 3));
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Eight rows are cheaper to sort than to walk through any index; forbid the sort and the table
      // walk to see that the query's shape can use the HNSW index at all.
      await client.query("SET LOCAL enable_seqscan = off");
      await client.query("SET LOCAL enable_sort = off");
      const { rows } = await client.query<{ "QUERY PLAN": string }>(`EXPLAIN ${text}`, params);
      await client.query("ROLLBACK");
      expect(rows.map((row) => row["QUERY PLAN"]).join("\n")).toContain(
        "Index Scan using kit_embedding_hnsw_cosine_idx",
      );
    } finally {
      client.release();
    }
  });
});
